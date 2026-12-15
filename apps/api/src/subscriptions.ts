import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { plans, type Plan, type Salon } from '../../../packages/contracts/index.js'
import { salonColumns } from './access.js'
import { Database } from './database.js'
import { production } from './env.js'
import { field, id, type Fields } from './validation.js'

export const paymentsQuery = `SELECT id, salon_id AS "salonId", plan, amount::int AS amount, months, created_at AS "createdAt", source FROM payments`

@Injectable()
export class Subscriptions {
  constructor(@Inject(Database) private db: Database) {}

  async subscribe(salonId: string, actorId: string, data: Fields, source: 'test' | 'admin') {
    if (source === 'test' && production) throw new ServiceUnavailableException('درگاه پرداخت هنوز فعال نیست.')
    const plan = plans.find((p) => p.id === data.plan)
    if (!plan) throw new BadRequestException('اشتراک را انتخاب کنید.')
    const months = data.months
    if (typeof months !== 'number' || ![1, 3, 6, 12].includes(months))
      throw new BadRequestException('مدت اشتراک درست نیست.')
    const requestId = field(data.requestId, 'شناسه درخواست', 128, 8)

    return this.db.transaction(
      async (query) => {
        // Serialize all checkouts for a salon, including simultaneous retries and plan changes.
        const [salon] = await query<Salon>(
          `SELECT ${salonColumns} FROM salons WHERE id=$1 AND ($2::boolean OR owner_id=$3) FOR UPDATE`,
          [id(salonId), source === 'admin', actorId],
        )
        if (!salon) throw new NotFoundException('سالن پیدا نشد.')
        const [existing] = await query<{ plan: Plan; months: number; source: string }>(
          'SELECT plan, months, source FROM payments WHERE salon_id=$1 AND actor_id=$2 AND request_id=$3',
          [salonId, actorId, requestId],
        )
        if (existing) {
          if (existing.plan !== plan.id || existing.months !== months || existing.source !== source) {
            throw new ConflictException('این شناسه برای درخواست دیگری استفاده شده است.')
          }
          return salon
        }
        if (salon.suspended) throw new ForbiddenException('برای فعال‌سازی سالن با پشتیبانی تماس بگیرید.')

        await query(
          `INSERT INTO payments(salon_id,actor_id,request_id,plan,months,amount,source)
                   VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            salonId,
            actorId,
            requestId,
            plan.id,
            months,
            source === 'admin' ? 0 : plan.price * months,
            source,
          ],
        )

        // Retain the remaining value of an active plan on an immediate switch.
        const previousPrice = plans.find((item) => item.id === salon.plan)?.price || 0
        const [updated] = await query<Salon>(
          `UPDATE salons SET plan=$2, expires_at =
          ((CASE WHEN plan=$2 AND expires_at>now() THEN expires_at ELSE now() END AT TIME ZONE 'Asia/Tehran')
            + make_interval(months => $3)) AT TIME ZONE 'Asia/Tehran'
          + CASE WHEN plan<>$2 AND expires_at>now() THEN (expires_at-now()) * $4::double precision ELSE interval '0' END
         WHERE id=$1 RETURNING ${salonColumns}`,
          [salonId, plan.id, months, previousPrice / plan.price],
        )
        return updated
      },
      source === 'admin' ? { admin: true } : { ownerId: actorId, salonId },
    )
  }
}
