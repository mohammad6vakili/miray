import { randomBytes } from 'node:crypto'
import { UnauthorizedException } from '@nestjs/common'
import type { Request, Response } from 'express'
import { salonSetupCookie, type Salon } from '../../../packages/contracts/index.js'
import { cookie, hash, hostOf, salonColumns } from './access.js'
import type { Database } from './database.js'

const handoffCookie = 'miray_handoff'
export const handoffSeconds = 30 * 60
const ticketPattern = /^[A-Za-z0-9_-]{43}$/

export function rememberHandoff(req: Request, res: Response, secret: string) {
  res.cookie(handoffCookie, secret, { ...cookie, maxAge: handoffSeconds * 1000 })
  if (req.cookies[salonSetupCookie] === secret) res.clearCookie(salonSetupCookie, cookie)
}

export const handoffExpired = () =>
  new UnauthorizedException('زمان ادامهٔ راه‌اندازی تمام شده است. با شمارهٔ خود دوباره وارد شوید.')

export async function findLaunch(db: Database, req: Request, requestId: string) {
  let pending = false
  const secrets = new Set([req.cookies[handoffCookie], req.cookies[salonSetupCookie]])
  for (const secret of secrets) {
    if (typeof secret !== 'string' || !ticketPattern.test(secret)) continue
    const ticket = hash(secret)
    const [record] = await db.scoped({ launchSession: ticket })<{
      purpose: 'setup' | 'launch'
      salonId: string | null
      ownerId: string | null
    }>(
      `SELECT s.purpose,l.salon_id AS "salonId",l.user_id AS "ownerId"
       FROM sessions s LEFT JOIN salon_launches l ON l.onboarding_session=s.token_hash AND l.request_id=$3
       WHERE s.token_hash=$1 AND s.host=$2 AND s.purpose IN ('setup','launch') AND s.expires_at>now()`,
      [ticket, hostOf(req), requestId],
    )
    if (record?.salonId && record.ownerId) {
      const [salon] = await db.scoped({ ownerId: record.ownerId, salonId: record.salonId })<Salon>(
        `SELECT ${salonColumns} FROM salons WHERE id=$1 AND owner_id=$2`,
        [record.salonId, record.ownerId],
      )
      if (salon) return { status: 'ready' as const, ticket, salon, secret }
    }
    pending ||= record?.purpose === 'setup'
  }
  return { status: pending ? ('pending' as const) : ('expired' as const) }
}

export async function renewLaunch(db: Database, req: Request, requestId: string, launchTicket: string) {
  const token = randomBytes(32).toString('base64url')
  const [refreshed] = await db.transaction(
    async (q) => {
      const [session] = await q(
        `SELECT token_hash FROM sessions WHERE token_hash=$1 AND host=$2 AND purpose='launch'
         AND expires_at>now() FOR UPDATE`,
        [launchTicket, hostOf(req)],
      )
      if (!session) return []
      return q(
        `UPDATE salon_launches SET token_hash=$3,redeemed_at=NULL,expires_at=least(
           now()+interval '5 minutes', (SELECT expires_at FROM sessions WHERE token_hash=$1))
         WHERE onboarding_session=$1 AND request_id=$2 RETURNING salon_id`,
        [launchTicket, requestId, hash(token)],
      )
    },
    { launchSession: launchTicket },
  )
  if (!refreshed) throw handoffExpired()
  return token
}
