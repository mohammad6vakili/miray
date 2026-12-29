'use client'

import { type AnimationItem } from 'lottie-web'
import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { persianDigits, type Salon, type SubscriptionReceipt } from '@/lib/api'
import { date, dateTime, Dialog, fa, planName } from '../shared'
import s from '../dashboard.module.css'
import styles from './PaymentSuccess.module.css'
import { successAnimation } from './successAnimation'

export function SuccessMark() {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = host.current
    if (!container || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let disposed = false
    let animation: AnimationItem | undefined
    import('lottie-web/build/player/lottie_light')
      .then(({ default: lottie }) => {
        if (disposed) return
        animation = lottie.loadAnimation({
          container,
          renderer: 'svg',
          loop: false,
          autoplay: true,
          animationData: successAnimation(),
        })
      })
      .catch(() => {
        // The static check also serves as the fallback when the player cannot load.
        if (!disposed) container.replaceChildren()
      })

    return () => {
      disposed = true
      animation?.destroy()
    }
  }, [])

  return (
    <div className={styles.mark} aria-hidden>
      <div className={styles.player} ref={host} />
      <span className={styles.fallback}>
        <Check size={40} strokeWidth={3} />
      </span>
    </div>
  )
}

export function PaymentSuccess({
  receipt,
  salon,
  close,
}: {
  receipt: SubscriptionReceipt
  salon: Salon
  close: () => void
}) {
  const { plan, action, salonName, paid, creditUsed, refId, startsAt, expiresAt } = receipt
  const name = planName(plan)
  const title = paid > 0 ? 'پرداخت موفق' : creditUsed > 0 ? 'تسویه با اعتبار' : 'ثبت موفق اشتراک'
  const upcoming =
    action === 'downgrade' &&
    salon.scheduled?.plan === plan &&
    Date.parse(salon.scheduled.startsAt) === Date.parse(startsAt)
  const historical =
    !upcoming &&
    (salon.suspended ||
      salon.plan !== plan ||
      !salon.expiresAt ||
      Date.parse(salon.expiresAt) !== Date.parse(expiresAt) ||
      Date.parse(expiresAt) <= Date.now() ||
      (action === 'downgrade' && Date.parse(startsAt) > Date.now()))
  const heading = historical
    ? `رسید پلن ${name}`
    : {
        purchase: `پلن ${name} برای شما فعال شد`,
        upgrade: `پلن ${name} برای شما فعال شد`,
        renew: `اشتراک پلن ${name} تمدید شد`,
        downgrade: upcoming ? `تغییر به پلن ${name} ثبت شد` : `پلن ${name} برای شما فعال شد`,
      }[action]

  return (
    <Dialog title={title} close={close}>
      <div className={styles.summary}>
        <SuccessMark />
        <h3>{heading}</h3>
        <p>
          {historical ? (
            <>
              این رسید مربوط به سوابق اشتراک «<bdi>{salonName}</bdi>» است.
            </>
          ) : upcoming ? (
            <>
              پلن جدید «<bdi>{salonName}</bdi>» از <time dateTime={startsAt}>{dateTime(startsAt)}</time> فعال
              می‌شود.
            </>
          ) : (
            <>
              اشتراک «<bdi>{salonName}</bdi>» تا <time dateTime={expiresAt}>{date(expiresAt)}</time> اعتبار
              دارد.
            </>
          )}
        </p>
      </div>
      {(paid > 0 || creditUsed > 0 || refId) && (
        <dl className={styles.receipt}>
          {paid > 0 && (
            <div>
              <dt>{receipt.source === 'wallet' ? 'پرداخت از کیف پول' : 'پرداخت با زرین‌پال'}</dt>
              <dd>{fa(paid)} تومان</dd>
            </div>
          )}
          {creditUsed > 0 && (
            <div>
              <dt>اعتبار مصرف‌شده</dt>
              <dd>{fa(creditUsed)} تومان</dd>
            </div>
          )}
          {refId && (
            <div className={styles.reference}>
              <dt>کد پیگیری</dt>
              <dd>
                <bdi dir="ltr">{persianDigits(refId)}</bdi>
              </dd>
            </div>
          )}
        </dl>
      )}
      <button type="button" className={s.primary + ' ' + s.full} onClick={close}>
        متوجه شدم
      </button>
    </Dialog>
  )
}
