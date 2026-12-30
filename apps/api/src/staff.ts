import { hashPassword } from './password.js'
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import {
  branchCapacity,
  isBranchExceptions,
  isBranchHours,
  staffKindLabels,
  staffRoleLabels,
  type Salon,
  type StaffMember,
  type StaffRoster,
} from '../../../packages/contracts/index.js'
import { Access, salonColumns } from './access.js'
import { Database, type Query } from './database.js'
import { staffReport } from './reports/staff.js'
import { assignedBranches, activeStaff, invitations, providerLimit } from './staff-access.js'
import { loadBranches } from './salon-state.js'
import { thumbnail } from './thumbnail.js'
import { field, flag, fullName, id, phone, unique, type Fields } from './validation.js'

type Context = {
  q: Query
  salon: Salon
  ownerId: string
  ownerPhone: string
  roster: StaffRoster
  actor?: StaffMember
}
type Mutation = (context: Context) => Promise<void>
const invalid = () => new BadRequestException('اطلاعات عضو تیم را بررسی کنید.')
const forbidden = () => new ForbiddenException('اجازهٔ انجام این کار را ندارید.')
const missing = () => new NotFoundException('عضو تیم پیدا نشد.')
const profileKeys = ['name', 'phone', 'kind', 'role', 'specialty', 'avatar', 'branchIds', 'password']

function staffPhone(input: unknown, ownerPhone: string) {
  const mobile = phone(input)
  if (mobile === process.env.MIRAY_ADMIN_PHONE || mobile === ownerPhone)
    throw new BadRequestException('شمارهٔ مالک سالن یا مدیر میرای را نمی‌توان به کارکنان اضافه کرد.')
  return mobile
}

function requireKeys(data: Fields, allowed: string[]) {
  const keys = Object.keys(data)
  if (keys.length === 0 || keys.some((key) => !allowed.includes(key))) throw invalid()
}

function requirePlan(roster: StaffRoster) {
  if (roster.providerLimit === 0) throw new ForbiddenException('برای مدیریت کارکنان، اشتراک فعال لازم است.')
}

function requireSlot(roster: StaffRoster) {
  const limit = roster.providerLimit
  if (limit === null) return
  const used = roster.members.filter((member) => member.enabled && member.kind === 'provider').length
  if (used >= limit) throw new ForbiddenException('ظرفیت خدمت‌دهندگان پلن تکمیل است.')
}

function branches(value: unknown, roster: StaffRoster, current?: StaffMember): string[] {
  if (!Array.isArray(value) || !value.length) throw new BadRequestException('حداقل یک شعبه انتخاب کنید.')
  const ids = value.map((key) => {
    if (typeof key !== 'string') throw invalid()
    return id(key).toLowerCase()
  })
  if (new Set(ids).size !== ids.length) throw invalid()
  for (const key of ids) {
    const branch = roster.branches.find((item) => item.id === key)
    if (!branch) throw new NotFoundException('شعبه پیدا نشد.')
    if (!branch.active && !current?.branchIds.includes(key))
      throw new ConflictException('برای انتساب عضو، شعبهٔ فعال انتخاب کنید.')
  }
  return ids
}

async function profile(data: Fields, roster: StaffRoster, current?: StaffMember) {
  const name = fullName('name' in data ? data.name : current?.name)
  const role = 'role' in data ? data.role : current?.role
  const kind = 'kind' in data ? data.kind : current?.kind
  if (typeof role !== 'string' || !Object.hasOwn(staffRoleLabels, role)) throw invalid()
  if (typeof kind !== 'string' || !Object.hasOwn(staffKindLabels, kind)) throw invalid()
  const specialty = 'specialty' in data ? field(data.specialty, 'تخصص', 100, 0) : (current?.specialty ?? '')
  const branchIds = branches('branchIds' in data ? data.branchIds : current?.branchIds, roster, current)
  const avatar = 'avatar' in data ? await thumbnail(data.avatar, 'عکس عضو تیم') : (current?.avatar ?? null)
  if (kind === 'provider' && (!current || (current.enabled && current.kind !== 'provider')))
    requireSlot(roster)
  return { name, kind, role, specialty, branchIds, avatar }
}

async function assign(q: Query, salonId: string, staffId: string, branchIds: string[]) {
  await q('DELETE FROM staff_branches WHERE salon_id=$1 AND staff_id=$2', [salonId, staffId])
  await q(
    `INSERT INTO staff_branches(salon_id,staff_id,branch_id)
     SELECT $1,$2,unnest($3::uuid[])`,
    [salonId, staffId, branchIds],
  )
}

async function readRoster(q: Query, salon: Salon, at: Date): Promise<StaffRoster> {
  const limit = providerLimit(salon, at)
  const branches = await loadBranches(q, salon, at)
  const members = await q<StaffMember>(
    `SELECT id, name, phone, kind, role, specialty, avatar, hours, exceptions, enabled,
            user_id IS NOT NULL AS invited, joined_at IS NOT NULL AS joined, version,
            (user_id IS NULL AND initial_password_hash IS NULL AND NOT EXISTS
              (SELECT 1 FROM users u WHERE u.phone=s.phone AND u.password_hash IS NOT NULL)
            ) AS "needsInitialPassword",
            ${assignedBranches}, (${activeStaff}) AS active, $3::int IS DISTINCT FROM 0 AS "canSchedule"
       FROM staff s WHERE salon_id=$1 ORDER BY created_at, id`,
    [salon.id, branchCapacity(salon, at.getTime()), limit],
  )
  return { members, branches, providerLimit: limit }
}

// A personal calendar spans all assignments. A branch manager cannot edit a
// colleague's schedule if the change would also affect another manager's branch.
function restrictRoster(roster: StaffRoster, actor: StaffMember): StaffRoster {
  const branches = roster.branches.filter((b) => b.active && actor.branchIds.includes(b.id))
  const visible = new Set(branches.map((b) => b.id))
  const members: StaffMember[] = []
  for (const member of roster.members) {
    const self = member.id === actor.id
    if (!member.active || (!self && actor.role === 'member')) continue
    const branchIds = member.branchIds.filter((key) => visible.has(key))
    if (!branchIds.length) continue
    const canSchedule =
      !self &&
      actor.role === 'manager' &&
      member.role !== 'manager' &&
      branchIds.length === member.branchIds.length
    const hidePrivate = !self && !canSchedule
    members.push({
      ...member,
      canSchedule,
      branchIds,
      phone: hidePrivate ? '' : member.phone,
      needsInitialPassword: undefined,
      invited: self && member.invited,
      joined: self && member.joined,
      exceptions: hidePrivate ? member.exceptions.map((item) => ({ ...item, title: '' })) : member.exceptions,
    })
  }
  return { members, branches, providerLimit: null }
}

async function updateMember(context: Context, memberId: string, body: Fields) {
  const { q, salon, roster, actor } = context
  const member = roster.members.find((item) => item.id === id(memberId))
  if (!member) throw missing()
  const { version, ...data } = body
  const schedule = 'hours' in data || 'exceptions' in data
  if (actor && (!schedule || !member.canSchedule)) throw forbidden()
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) throw invalid()
  if (version !== member.version)
    throw new ConflictException('اطلاعات عضو تغییر کرده است. دوباره بررسی کنید.')
  const key = [salon.id, member.id]
  if ('invited' in data) {
    requireKeys(data, ['invited'])
    const invited = flag(data.invited)
    if (invited) {
      requirePlan(roster)
      if (!member.active) throw new ConflictException('برای دعوت، ابتدا عضو و شعبهٔ او را فعال کنید.')
      if (
        member.phone === process.env.MIRAY_ADMIN_PHONE ||
        (member.phone === context.ownerPhone && member.kind !== 'provider')
      )
        throw invalid()
    }
    if (invited === member.invited) return
    if (invited) {
      // A new account receives the password supplied when its staff profile was saved.
      // Existing accounts retain their credentials when joining any salon.
      const [existing] = await q('SELECT 1 FROM users WHERE phone=$1', [member.phone])
      if (!existing) {
        const [draft] = await q<{ initial_password_hash: string | null }>(
          'SELECT initial_password_hash FROM staff WHERE salon_id=$1 AND id=$2',
          key,
        )
        if (!draft?.initial_password_hash)
          throw new BadRequestException(
            'برای دعوت این همکار، ابتدا رمز عبور اولیه را در مشخصات او وارد کنید.',
          )
        await q(
          'INSERT INTO users(phone,name,password_hash) VALUES ($1,$2,$3) ON CONFLICT(phone) DO NOTHING',
          [member.phone, fullName(member.name), draft.initial_password_hash],
        )
      }
      await q(
        `UPDATE staff SET user_id=(SELECT id FROM users WHERE phone=$3), invited_at=statement_timestamp(),
                          joined_at=CASE WHEN $3=$4 THEN statement_timestamp() END,
                          initial_password_hash=NULL, version=version+1 WHERE salon_id=$1 AND id=$2`,
        [...key, member.phone, context.ownerPhone],
      )
    } else {
      await q(
        'UPDATE staff SET user_id=NULL,invited_at=NULL,joined_at=NULL,version=version+1 WHERE salon_id=$1 AND id=$2',
        key,
      )
    }
    return
  }
  if ('enabled' in data) {
    requireKeys(data, ['enabled'])
    const enabled = flag(data.enabled)
    if (enabled === member.enabled) return
    if (enabled) {
      requirePlan(roster)
      if (member.kind === 'provider') requireSlot(roster)
      if (!roster.branches.some((b) => b.active && member.branchIds.includes(b.id)))
        throw new ConflictException('ابتدا یک شعبهٔ فعال برای این عضو انتخاب کنید.')
    }
    await q('UPDATE staff SET enabled=$3,version=version+1 WHERE salon_id=$1 AND id=$2', [...key, enabled])
    return
  }
  requirePlan(roster)
  if (schedule) {
    const column = 'hours' in data ? 'hours' : 'exceptions'
    requireKeys(data, [column])
    const value = data[column]
    if (column === 'hours' ? value !== null && !isBranchHours(value) : !isBranchExceptions(value))
      throw new BadRequestException(
        'تاریخ‌ها و ساعت‌های کاری را بررسی کنید. بازه‌ها نباید هم‌پوشانی داشته باشند.',
      )
    await q(`UPDATE staff SET ${column}=$3,version=version+1 WHERE salon_id=$1 AND id=$2`, [
      ...key,
      value === null ? null : JSON.stringify(value),
    ])
    return
  }
  requireKeys(data, profileKeys)
  if ('phone' in data && member.invited)
    throw new ConflictException('برای اصلاح شماره، ابتدا دسترسی ورود را لغو کنید.')
  if ('password' in data && member.invited)
    throw new ConflictException('همکار می‌تواند رمز عبورش را در حساب کاربری خودش تغییر دهد.')
  const passwordHash = 'password' in data ? await hashPassword(data.password) : null
  const mobile = 'phone' in data ? staffPhone(data.phone, context.ownerPhone) : member.phone
  const next = await profile(data, roster, member)
  if (mobile === context.ownerPhone && next.kind !== 'provider')
    throw new BadRequestException('پروفایل مالک فقط می‌تواند خدمت‌دهنده باشد.')
  await unique(
    q(
      `UPDATE staff SET name=$3,kind=$4,role=$5,specialty=$6,avatar=$7,phone=$8,
       initial_password_hash=CASE WHEN $9::text IS NOT NULL THEN $9 WHEN phone<>$8 THEN NULL ELSE initial_password_hash END,
       version=version+1
       WHERE salon_id=$1 AND id=$2`,
      [...key, next.name, next.kind, next.role, next.specialty, next.avatar, mobile, passwordHash],
    ),
    'این شماره قبلاً به کارکنان سالن اضافه شده است.',
  )
  if ('branchIds' in data) await assign(q, salon.id, member.id, next.branchIds)
}

@Controller('salons/:id/staff')
export class StaffController {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(Access) private access: Access,
  ) {}

  private async withRoster(req: Request, salonId: string, mutate?: Mutation, ownerOnly = false) {
    const { user, tenantId, token, providerMode } = await this.access.salonAccount(req)
    if (tenantId && tenantId !== salonId) throw new NotFoundException('سالن پیدا نشد.')
    const grant = (await invitations(this.db, user.id, id(salonId), token)).find(
      (invitation) => providerMode || invitation.ownerId !== user.id,
    )
    if (providerMode && (!grant || ownerOnly || mutate)) throw forbidden()
    if (ownerOnly && grant) throw forbidden()
    const ownerId = grant?.ownerId ?? user.id
    return this.db.transaction(
      async (q) => {
        // Acquire the same salon lock as plan changes and branch mutations before
        // evaluating capacity, assignment scope, invitation or version.
        const [locked] = await q(
          'SELECT id FROM salons WHERE id=$1 AND owner_id=$2 FOR ' + (mutate ? 'UPDATE' : 'SHARE'),
          [salonId, ownerId],
        )
        if (!locked) throw tenantId ? forbidden() : new NotFoundException('سالن پیدا نشد.')
        const [{ at, ...salon }] = await q<Salon & { at: Date }>(
          `SELECT ${salonColumns}, statement_timestamp() AS at FROM salons WHERE id=$1`,
          [salonId],
        )
        const roster = await readRoster(q, salon, at)
        const actor = grant && roster.members.find((member) => member.id === grant.id)
        if (grant) {
          if (!actor?.active || !actor.joined || actor.phone !== user.phone)
            throw tenantId ? forbidden() : new NotFoundException('سالن پیدا نشد.')
          const [current] = await q('SELECT id FROM staff WHERE id=$1 AND user_id=$2 AND invited_at=$3', [
            grant.id,
            user.id,
            grant.invitedAt,
          ])
          if (!current) throw forbidden()
        }
        let visible = actor
          ? restrictRoster(roster, providerMode ? { ...actor, role: 'member' } : actor)
          : roster
        if (mutate) {
          await mutate({ q, salon, ownerId, ownerPhone: user.phone, roster: visible, actor })
          const updated = await readRoster(q, salon, at)
          visible = actor ? restrictRoster(updated, actor) : updated
        }
        return { salon, roster: visible, at }
      },
      { ownerId, salonId },
    )
  }

  @Get()
  async list(@Req() req: Request, @Param('id') salonId: string) {
    return (await this.withRoster(req, salonId)).roster
  }

  @Get('export')
  async download(@Req() req: Request, @Param('id') salonId: string) {
    const { salon, roster, at } = await this.withRoster(req, salonId, undefined, true)
    return staffReport(salon, roster, at)
  }

  @Post()
  async add(@Req() req: Request, @Param('id') salonId: string, @Body() data: Fields) {
    const result = await this.withRoster(
      req,
      salonId,
      async ({ q, salon, ownerId, ownerPhone, roster }) => {
        requirePlan(roster)
        requireKeys(data, [...profileKeys, 'ownProfile'])
        const member = await profile(data, roster)
        const ownProfile = data.ownProfile === true
        if (ownProfile && (phone(data.phone) !== ownerPhone || member.kind !== 'provider')) throw invalid()
        const mobile = ownProfile ? ownerPhone : staffPhone(data.phone, ownerPhone)
        const passwordHash = ownProfile ? null : await hashPassword(data.password)
        const [row] = await unique(
          q<{ id: string }>(
            `INSERT INTO staff(salon_id,owner_id,name,phone,role,kind,specialty,avatar,initial_password_hash,user_id,invited_at,joined_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $10::bool THEN $2::uuid END,
             CASE WHEN $10 THEN statement_timestamp() END,CASE WHEN $10 THEN statement_timestamp() END)
           RETURNING id`,
            [
              salon.id,
              ownerId,
              member.name,
              mobile,
              member.role,
              member.kind,
              member.specialty,
              member.avatar,
              passwordHash,
              ownProfile,
            ],
          ),
          'این شماره قبلاً به کارکنان سالن اضافه شده است.',
        )
        await assign(q, salon.id, row.id, member.branchIds)
      },
      true,
    )
    return result.roster
  }

  @Patch(':memberId')
  async edit(
    @Req() req: Request,
    @Param('id') salonId: string,
    @Param('memberId') memberId: string,
    @Body() data: Fields,
  ) {
    return (await this.withRoster(req, salonId, (context) => updateMember(context, memberId, data))).roster
  }
}
