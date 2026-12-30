'use client'

import { CircleAlert, Plus, RefreshCw } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { FieldError } from '@/components/Controls'
import { TomanInput } from '@/components/Inputs'
import { Skeleton } from '@/components/Skeleton'
import {
  api,
  ApiError,
  formatNumber,
  minimumGatewayToman,
  persianDigits,
  walletDepositLabels,
  walletMaxAmount,
  type WalletDepositCheckout,
  type WalletDepositResult,
  type WalletDeposits,
} from '@/lib/api'
import { dateTime, Dialog, errorMessage, handleFailure, Notice, useDashboard } from '../shared'
import { SuccessMark } from '../subscription/PaymentSuccess'
import { money } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'
import d from './Deposits.module.css'

export function useWalletDeposits(path: string) {
  const [data, setData] = useState<WalletDeposits>()
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const reload = useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    try {
      const next = await api<WalletDeposits>(path, 'GET', undefined, controller.signal)
      if (!controller.signal.aborted) {
        setError('')
        setData(next)
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(errorMessage(err))
    }
  }, [path])
  useEffect(() => {
    void reload()
    window.addEventListener('focus', reload)
    return () => {
      request.current?.abort()
      window.removeEventListener('focus', reload)
    }
  }, [reload])
  return { data, error, reload }
}

const presets = [1_000_000, 2_500_000, 5_000_000]

function DepositForm({
  path,
  personal,
  close,
  settled,
}: {
  path: string
  personal: boolean
  close: () => void
  settled: () => void
}) {
  const { view } = useDashboard()
  const [amount, setAmount] = useState<number | null>(null)
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [paid, setPaid] = useState<WalletDepositResult>()
  const input = useRef<HTMLInputElement>(null)
  const submission = useRef<{ amount: number; id: string }>(null)
  const locked = useRef(false)
  const errorId = useId()
  const error =
    amount == null
      ? 'مبلغ واریز را وارد کنید.'
      : amount < minimumGatewayToman
        ? 'حداقل مبلغ ' + money(minimumGatewayToman) + ' است.'
        : amount > walletMaxAmount
          ? 'حداکثر مبلغ ' + money(walletMaxAmount) + ' است.'
          : ''

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return
      locked.current = false
      setBusy(false)
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (locked.current) return
    setTouched(true)
    if (error || amount == null) {
      input.current?.focus()
      return
    }
    if (submission.current?.amount !== amount) submission.current = { amount, id: crypto.randomUUID() }
    locked.current = true
    setBusy(true)
    try {
      const result = await api<WalletDepositCheckout>(path + '/checkout', 'POST', {
        amount,
        requestId: submission.current.id,
        ...(personal && view === 'provider' ? { as: view } : {}),
      })
      if (result.status === 'redirect') {
        window.location.assign(result.url)
        return
      }
      setPaid(result)
      settled()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) submission.current = null
      handleFailure(err)
    }
    locked.current = false
    setBusy(false)
  }

  return (
    <Dialog title={paid ? 'واریز موفق' : 'افزایش موجودی'} close={close} busy={busy} className={d.dialog}>
      {paid ? (
        <DepositReceipt result={paid} close={close} />
      ) : (
        <form className={s.stack} noValidate onSubmit={submit}>
          <p className={s.subtle}>
            {personal
              ? 'مبلغ به کیف پول شخصی شما اضافه می‌شود.'
              : 'مبلغ به موجودی قابل استفادهٔ سالن اضافه می‌شود.'}
          </p>
          <label className={s.field}>
            مبلغ واریز (تومان)
            <TomanInput
              ref={input}
              placeholder="مثلاً ۱٬۰۰۰٬۰۰۰"
              value={amount}
              onValueChange={setAmount}
              disabled={busy}
              required
              aria-invalid={touched && !!error}
              aria-describedby={touched && error ? errorId : undefined}
            />
            <FieldError id={errorId} message={touched ? error : ''} />
          </label>
          <div className={d.presets} role="group" aria-label="مبلغ پیشنهادی به تومان">
            {presets.map((value) => (
              <button
                type="button"
                className={s.secondary}
                key={value}
                disabled={busy}
                aria-pressed={amount === value}
                onClick={() => setAmount(value)}
              >
                {formatNumber(value)}
              </button>
            ))}
          </div>
          <div className={s.actions + ' ' + d.actions}>
            <button type="button" className={s.secondary} disabled={busy} onClick={close}>
              انصراف
            </button>
            <button type="submit" className={s.primary + ' ' + s.grow} disabled={busy}>
              {busy ? 'در حال انتقال به درگاه…' : 'پرداخت آنلاین'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

export function DepositButton({
  path,
  personal = false,
  disabled,
  settled,
}: {
  path: string
  personal?: boolean
  disabled?: boolean
  settled: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={s.secondary + ' ' + d.deposit}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Plus size={17} aria-hidden /> افزایش موجودی
      </button>
      {open && (
        <DepositForm
          path={path}
          personal={personal}
          close={() => {
            setOpen(false)
            settled()
          }}
          settled={settled}
        />
      )}
    </>
  )
}

type Confirmation = { checkoutId: string; authority?: string; status?: string }

function DepositReceipt({ result, close }: { result: WalletDepositResult; close: () => void }) {
  return (
    <div className={s.stack}>
      {result.status === 'paid' ? (
        <>
          <div className={d.receipt}>
            <SuccessMark />
            <h3>{money(result.amount)} به کیف پول اضافه شد</h3>
          </div>
          {result.refId && (
            <dl className={s.details}>
              <div>
                <dt>کد پیگیری</dt>
                <dd>
                  <bdi dir="ltr">{persianDigits(result.refId)}</bdi>
                </dd>
              </div>
            </dl>
          )}
        </>
      ) : (
        <Notice kind="hint">
          {result.status === 'cancelled' ? 'پرداخت لغو شد.' : 'پرداخت توسط درگاه تأیید نشد.'} موجودی کیف پول
          تغییری نکرده است.
        </Notice>
      )}
      <button type="button" className={s.primary + ' ' + s.full} onClick={close}>
        بازگشت به کیف پول
      </button>
    </div>
  )
}

function VerifyDeposit({
  path,
  confirmation,
  close,
  settled,
}: {
  path: string
  confirmation: Confirmation
  close: () => void
  settled: () => void
}) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<WalletDepositResult>()
  const [issue, setIssue] = useState('')
  const refresh = useEffectEvent(settled)
  const checking = !result && !issue
  useEffect(() => {
    const request = new AbortController()
    api<WalletDepositResult>(path + '/verify', 'POST', confirmation, request.signal)
      .then((value) => {
        if (request.signal.aborted) return
        setResult(value)
        refresh()
      })
      .catch((err) => {
        if (request.signal.aborted) return
        handleFailure(err)
        setIssue('نتیجهٔ تراکنش دریافت نشد. می‌توانید همین پرداخت را دوباره بررسی کنید.')
      })
    return () => request.abort()
  }, [path, confirmation, attempt])
  return (
    <Dialog title={result ? walletDepositLabels[result.status] : 'نتیجهٔ واریز'} close={close} busy={checking}>
      {result ? (
        <DepositReceipt result={result} close={close} />
      ) : issue ? (
        <div className={s.stack}>
          <Notice kind="error">{issue}</Notice>
          <button
            type="button"
            className={s.primary + ' ' + s.full}
            onClick={() => {
              setIssue('')
              setAttempt((n) => n + 1)
            }}
          >
            <RefreshCw size={16} aria-hidden /> بررسی دوبارهٔ پرداخت
          </button>
        </div>
      ) : (
        <div className={s.stack} role="status" aria-label="در حال بررسی واریز">
          <div className={d.receipt}>
            <Skeleton width={74} height={74} radius="50%" />
            <Skeleton width="64%" />
          </div>
          <Skeleton height={44} radius={12} />
        </div>
      )}
    </Dialog>
  )
}

export function DepositHistory({
  path,
  salonId,
  data,
  error,
  reload,
  settled,
}: {
  path: string
  salonId?: string
  data?: WalletDeposits
  error: string
  reload: () => void
  settled: () => void
}) {
  const query = useSearchParams()
  const checkoutId = query.get('depositId')
  const gatewaySalon = query.get('salonId')
  const [selected, setSelected] = useState<string>()
  const fromGateway = !!checkoutId && (salonId ?? null) === gatewaySalon
  const target = fromGateway ? checkoutId : selected
  // Memoize the request independently of balance refreshes.
  const authority = fromGateway ? (query.get('Authority') ?? '') : undefined
  const status = fromGateway ? (query.get('Status') ?? '') : undefined
  const confirmation = useMemo(
    () => (target ? { checkoutId: target, authority, status } : undefined),
    [target, authority, status],
  )

  function close() {
    if (fromGateway) {
      const url = new URL(window.location.href)
      for (const key of ['salonId', 'depositId', 'Authority', 'Status']) url.searchParams.delete(key)
      window.history.replaceState(null, '', url)
    }
    setSelected(undefined)
  }

  return (
    <>
      {(!salonId || error || !!data?.deposits.length) && (
        <section className={s.panel + ' ' + d.history}>
          <h2>{salonId ? 'واریزهای تأییدنشده' : 'سوابق واریز'}</h2>
          {error && (
            <div className={s.row}>
              <CircleAlert size={16} aria-hidden />
              <p>سوابق واریز دریافت نشد.</p>
              <button type="button" className={s.textAction} onClick={reload}>
                تلاش دوباره
              </button>
            </div>
          )}
          {data ? (
            data.deposits.length ? (
              <ul>
                {data.deposits.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{money(item.amount)}</strong>
                      <small>{dateTime(item.createdAt)}</small>
                    </div>
                    <div>
                      <span className={s.badge + (item.status === 'paid' ? ' ' + s.active : '')}>
                        {walletDepositLabels[item.status]}
                      </span>
                      {item.refId && (
                        <small>
                          کد پیگیری <bdi dir="ltr">{persianDigits(item.refId)}</bdi>
                        </small>
                      )}
                    </div>
                    {item.status !== 'paid' && data.gatewayAvailable && (
                      <button type="button" className={s.textAction} onClick={() => setSelected(item.id)}>
                        بررسی وضعیت
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>هنوز واریزی ثبت نشده است.</p>
            )
          ) : (
            !error && (
              <div className={d.pending} role="status" aria-label="در حال دریافت سوابق واریز">
                <Skeleton width={138} />
                <Skeleton width={82} />
              </div>
            )
          )}
        </section>
      )}
      {target && confirmation && (
        <VerifyDeposit key={target} path={path} confirmation={confirmation} close={close} settled={settled} />
      )}
    </>
  )
}

export function PersonalBalance({
  data,
  failed,
  path,
  settled,
}: {
  data?: WalletDeposits
  failed: boolean
  path: string
  settled: () => void
}) {
  return (
    <section className={s.panel + ' ' + w.balance}>
      <h2>موجودی کیف پول شخصی</h2>
      <div className={d.balanceLine}>
        <div className={w.total} aria-busy={!data && !failed} aria-live="polite">
          <strong>
            {data ? formatNumber(data.available) : failed ? 'نامشخص' : <Skeleton width={80} height={22} />}
          </strong>
          {(data || !failed) && 'تومان'}
        </div>
        <DepositButton path={path} personal disabled={!data?.gatewayAvailable} settled={settled} />
      </div>
      {data && !data.gatewayAvailable && <p>واریز آنلاین فعلاً در دسترس نیست.</p>}
    </section>
  )
}
