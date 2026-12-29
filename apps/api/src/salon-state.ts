import { branchCapacity, type Branch, type Salon } from '../../../packages/contracts/index.js'
import type { Query } from './database.js'

export const currentPlan = 'miray_current_plan(plan,expires_at,next_plan)'
export const scheduled = 'next_plan IS NOT NULL AND expires_at > statement_timestamp()'
export const termColumns = `${currentPlan} AS plan,
  CASE WHEN ${scheduled} THEN expires_at ELSE coalesce(next_expires_at,expires_at) END AS "expiresAt"`

// Keep branch priority consistent across settings, the roster and sign-in.
// LIMIT NULL preserves an unlimited plan. A downgrade never deletes a branch.
const branchOrder = 'is_primary DESC, created_at, id'
export const activeBranches = `SELECT id FROM branches WHERE salon_id=$1 AND enabled
  ORDER BY ${branchOrder} LIMIT $2::int`

export function loadBranches(q: Query, salon: Salon, at: Date) {
  return q<Branch>(
    `SELECT id, name, phone, province, city, address, hours, location, exceptions,
            exceptions_version AS "exceptionsVersion", is_primary AS "primary", enabled,
            id IN (${activeBranches}) AS active
       FROM branches WHERE salon_id=$1 ORDER BY ${branchOrder}`,
    [salon.id, branchCapacity(salon, at.getTime())],
  )
}
