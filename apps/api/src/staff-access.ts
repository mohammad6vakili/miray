import {
  activePlan,
  branchCapacity,
  liveFeature,
  plans,
  type Salon,
  type StaffRole,
  type StaffKind,
} from '../../../packages/contracts/index.js'
import type { Database, Query } from './database.js'
import { activeBranches, termColumns } from './salon-state.js'

type Term = Pick<Salon, 'plan' | 'expiresAt' | 'suspended'>

// Both session resolution and roster display must apply the same order and limits.
// Paused slots survive a downgrade, and resume automatically when capacity returns.
export function providerLimit(salon: Term, at: Date) {
  const plan = activePlan(salon, at.getTime())
  if (!plan || !liveFeature(plan, 'staff')) return 0
  return plans.find((item) => item.id === plan)!.providers
}

// Staff access and roster availability share this predicate. Count each enabled
// provider once, independently of how many branches they are assigned to.
// Bind $1 = salon, $2 = branch slots, $3 = provider slots (zero when inactive).
export const activeStaff = `s.enabled AND $3::int IS DISTINCT FROM 0
  AND (s.kind='employee' OR $3::int IS NULL OR s.id IN (
    SELECT id FROM staff WHERE salon_id=$1 AND enabled AND kind='provider'
    ORDER BY created_at, id LIMIT $3::int
  ))
  AND EXISTS (
    SELECT 1 FROM staff_branches b WHERE b.salon_id=s.salon_id AND b.staff_id=s.id
      AND b.branch_id IN (${activeBranches})
  )`

export const assignedBranches = `ARRAY(SELECT branch_id FROM staff_branches b
    WHERE b.salon_id=s.salon_id AND b.staff_id=s.id ORDER BY branch_id) AS "branchIds"`

type Grant = { id: string; salonId: string; ownerId: string; invitedAt: string }

// A session predating a grant cannot pick up access by refreshing its cookie.
// Only a fresh sign-in (no existing session token) can accept a new invitation.
export function invitations(db: Database, userId: string, salonId: string | null, token?: string) {
  return db.scoped({ staffUserId: userId, salonId })<Grant>(
    `SELECT id, salon_id AS "salonId", owner_id AS "ownerId", invited_at::text AS "invitedAt"
       FROM staff WHERE enabled AND user_id=$1 AND ($2::uuid IS NULL OR salon_id=$2)
       AND ($3::text IS NULL OR (joined_at IS NOT NULL AND (owner_id=user_id OR invited_at <=
         (SELECT signed_in_at FROM sessions WHERE user_id=$1 AND token_hash=$3))))
       ORDER BY created_at DESC, id`,
    [userId, salonId, token ?? null],
  )
}

type Workspace = Pick<Salon, 'id' | 'name' | 'slug' | 'logo'> & Term & { at: Date }

export async function staffSalons(
  db: Database,
  userId: string,
  tenantId: string | null,
  includePhotos: boolean,
  token?: string,
  acceptInvitation = true,
) {
  const salons: Salon[] = []
  for (const grant of await invitations(db, userId, tenantId, token)) {
    // The (salon_id, owner_id) pair comes from the authenticated grant's composite FK.
    // Re-check the link under the same lock used by revocation, billing and branch edits.
    const workspace = await db.transaction(
      async (q: Query): Promise<Salon | null> => {
        const [locked] = await q('SELECT id FROM salons WHERE id=$1 FOR SHARE', [grant.salonId])
        if (!locked) return null
        const [salon] = await q<Workspace>(
          `SELECT id, name, slug, suspended, ${termColumns}, statement_timestamp() AS at
             ${includePhotos ? ', logo' : ''} FROM salons WHERE id=$1`,
          [grant.salonId],
        )
        const limit = providerLimit(salon, salon.at)
        if (limit === 0) return null
        const [member] = await q<{ name: string; role: StaffRole; kind: StaffKind; joined: boolean }>(
          `SELECT name,role,kind,joined_at IS NOT NULL AS joined FROM staff s WHERE s.salon_id=$1
             AND ${activeStaff} AND s.id=$4 AND s.user_id=$5 AND s.invited_at=$6`,
          [salon.id, branchCapacity(salon, salon.at.getTime()), limit, grant.id, userId, grant.invitedAt],
        )
        if (!member) return null
        if (acceptInvitation && !token && !member.joined) {
          await q(
            'UPDATE staff SET joined_at=statement_timestamp() WHERE id=$1 AND user_id=$2 AND joined_at IS NULL',
            [grant.id, userId],
          )
        }
        // Never expose the salon's financials, future plan, contact or custom-domain metadata.
        return {
          id: salon.id,
          name: salon.name,
          slug: salon.slug,
          logo: salon.logo,
          plan: null,
          expiresAt: salon.expiresAt,
          suspended: false,
          billingRevision: '',
          credit: 0,
          scheduled: null,
          phone: '',
          province: '',
          city: '',
          address: '',
          domain: null,
          domainStatus: null,
          domainNote: '',
          staff: { id: grant.id, role: member.role, name: member.name, kind: member.kind },
        }
      },
      { ownerId: grant.ownerId, salonId: grant.salonId },
    )
    if (workspace) salons.push(workspace)
  }
  return salons
}
