'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Clock3, Landmark, Link2, Pencil, Plus, RefreshCw, Trash2, Wallet } from 'lucide-react'
import { BankLogo, MaskedCard } from '@/components/BankIdentity'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { api, ApiError, persianDigits, type BankAccount, type Salon, type SalonWallet } from '@/lib/api'
import { errorMessage, fa, handleFailure, Notice, PageTitle, useDashboard } from '../shared'
import { Activity, Details, type ActivityTab, type Detail } from './Activity'
import { AccountForm } from './AccountForm'
import { PaymentForm, type Mutation } from './Forms'
import { Iban, money } from './display'
import { useWalletBalance } from './Balance'
import { DepositButton, DepositHistory, useWalletDeposits } from './Deposits'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

function useWallet(path: string, editing: boolean) {
  const { publish } = useWalletBalance()
  const [wallet, setWallet] = useState<SalonWallet | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const reading = useRef<AbortController | null>(null)
  const writing = useRef(false)

  const load = useCallback(async () => {
    if (writing.current) return
    reading.current?.abort()
    const request = new AbortController()
    reading.current = request
    setLoading(true)
    try {
      const next = await api<SalonWallet>(path, 'GET', undefined, request.signal)
      if (!request.signal.aborted) {
        setWallet(next)
        publish(next)
        setError('')
      }
    } catch (err) {
      if (!request.signal.aborted) {
        if (err instanceof ApiError && [401, 403, 404].includes(err.status)) setWallet(null)
        publish(null)
        setError(errorMessage(err))
      }
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }, [path, publish])

  useEffect(() => {
    load()
    return () => reading.current?.abort()
  }, [load])

  useEffect(() => {
    // Preserve an open form and its retry key if a background refresh fails.
    if (editing) return
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [editing, load])

  const mutate: Mutation = async (route, body, method) => {
    if (writing.current) return null
    writing.current = true
    reading.current?.abort()
    setLoading(false)
    setBusy(true)
    try {
      const next = await api<SalonWallet & { createdLinkId?: string }>(
        path + route,
        method ?? (body ? 'POST' : 'DELETE'),
        body,
      )
      setWallet(next)
      publish(next)
      setError('')
      return next
    } catch (err) {
      handleFailure(err)
      if (err instanceof ApiError && [403, 404, 409].includes(err.status)) {
        writing.current = false
        await load()
      }
      return null
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  return { wallet, error, loading, load, mutate, busy }
}

type Action =
  'withdraw' | 'add' | 'addBeforeWithdrawal' | 'link' | { kind: 'edit' | 'delete'; account: BankAccount }

function OwnerWallet({ salon }: { salon: Salon }) {
  const path = '/salons/' + salon.id + '/wallet'
  const [action, setAction] = useState<Action | null>(null)
  const { wallet, error, loading, load, mutate, busy } = useWallet(path, !!action)
  const depositPath = path + '/deposits'
  const deposits = useWalletDeposits(depositPath)
  const [tab, setTab] = useState<ActivityTab>('all')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [notice, setNotice] = useState('')
  function deposited() {
    void load()
    void deposits.reload()
  }
  const pending = !wallet && (!error || loading)
  const readonly = salon.suspended || !!error
  const linksEnabled = !readonly && !!wallet?.gatewayAvailable
  const pendingAccounts = new Set(
    wallet?.withdrawals
      .filter((item) => item.status === 'requested' || item.status === 'approved')
      .map((item) => item.account.id),
  )

  function open(next: Action | null) {
    setNotice('')
    setAction(next)
  }

  const close = () => setAction(null)

  return (
    <>
      <PageTitle title="کیف پول سالن" description="واریز، دریافت پرداخت مشتریان و برداشت وجه">
        {pending && !salon.suspended && (
          <Skeleton
            className={w.createPlaceholder}
            height="var(--control-height)"
            radius="var(--control-radius)"
          />
        )}
        {linksEnabled && (
          <button className={s.primary + ' ' + w.create} onClick={() => open('link')}>
            <Link2 size={18} /> ساخت لینک پرداخت
          </button>
        )}
      </PageTitle>
      <div className={s.stack}>
        {error && !pending && (
          <Notice kind="error">
            {error}{' '}
            <button className={s.textAction} onClick={load} disabled={loading}>
              تلاش دوباره
            </button>
          </Notice>
        )}
        {(wallet || pending) && (
          <>
            {notice && <Notice kind="success">{notice}</Notice>}
            <div className={w.top} aria-busy={loading || pending}>
              <section className={s.panel + ' ' + w.balance}>
                <div className={s.between}>
                  <h2 className={s.row}>
                    <Wallet size={20} /> موجودی قابل برداشت
                  </h2>
                  <button
                    className={w.refresh}
                    aria-label="به‌روزرسانی کیف پول"
                    aria-busy={loading || pending}
                    disabled={loading || pending}
                    onClick={load}
                  >
                    {loading || pending ? (
                      <Skeleton width={17} height={17} radius="50%" />
                    ) : (
                      <RefreshCw size={17} />
                    )}
                  </button>
                </div>
                <div className={w.total} aria-live="polite">
                  <strong>{wallet ? fa(wallet.available) : <Skeleton width="3.5em" height="0.8em" />}</strong>{' '}
                  تومان
                </div>
                <div className={w.balanceFoot}>
                  <span>
                    <Clock3 size={16} /> رزرو شده برای برداشت{' '}
                    <b>{wallet ? money(wallet.held) : <Skeleton width={54} />}</b>
                  </span>
                  {!salon.suspended && (
                    <div className={w.balanceActions}>
                      <button
                        className={s.secondary + ' ' + w.withdrawAction}
                        disabled={readonly || !wallet?.available}
                        onClick={() => open(wallet?.accounts.length ? 'withdraw' : 'addBeforeWithdrawal')}
                      >
                        <ArrowUpRight size={17} /> درخواست برداشت
                      </button>
                      <DepositButton path={depositPath} disabled={!linksEnabled} settled={deposited} />
                    </div>
                  )}
                </div>
              </section>
              <section className={s.panel + ' ' + w.accounts}>
                <div className={s.between}>
                  <h2 className={s.row}>
                    <Landmark size={19} /> حساب‌های بانکی
                  </h2>
                  {!readonly && (
                    <button className={s.textAction} disabled={!wallet} onClick={() => open('add')}>
                      <Plus size={17} /> افزودن حساب
                    </button>
                  )}
                </div>
                {!wallet ? (
                  <SkeletonGroup className={w.accountList} label="در حال دریافت حساب‌های بانکی">
                    <div className={w.accountHead + ' ' + w.pendingAccount}>
                      <Skeleton width={43} height={43} radius={13} />
                      <div className={s.grow}>
                        <Skeleton width="42%" />
                        <div className={w.accountOwner}>
                          <Skeleton width="72%" />
                        </div>
                      </div>
                    </div>
                  </SkeletonGroup>
                ) : wallet.accounts.length ? (
                  <ul className={w.accountList}>
                    {wallet.accounts.map((account) => {
                      const pending = pendingAccounts.has(account.id)
                      const label =
                        account.bank +
                        ' به نام ' +
                        account.holder +
                        '، شبای منتهی به ' +
                        persianDigits(account.iban.slice(-4))
                      return (
                        <li key={account.id}>
                          <div className={w.accountHead}>
                            <div className={w.bankLogo}>
                              <BankLogo bank={account.bank} size={29} />
                            </div>
                            <div className={s.grow}>
                              <strong>{account.bank}</strong>
                              <div className={w.accountOwner}>
                                {account.holder}
                                {account.cardLast4 && <MaskedCard last4={account.cardLast4} />}
                              </div>
                            </div>
                            {!readonly && !pending && (
                              <div className={w.tools}>
                                <button
                                  className={s.close}
                                  onClick={() => open({ kind: 'edit', account })}
                                  title="ویرایش حساب"
                                  aria-label={'ویرایش حساب ' + label}
                                >
                                  <Pencil size={16} aria-hidden />
                                </button>
                                <button
                                  className={s.close}
                                  onClick={() => open({ kind: 'delete', account })}
                                  title="حذف حساب"
                                  aria-label={'حذف حساب ' + label}
                                >
                                  <Trash2 size={16} aria-hidden />
                                </button>
                              </div>
                            )}
                          </div>
                          <Iban value={account.iban} />
                          {pending && (
                            <small className={s.subtle}>
                              ویرایش و حذف پس از تعیین تکلیف برداشت ممکن است.
                            </small>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className={s.subtle}>برای برداشت از کیف پول، حساب بانکی خود را اضافه کنید.</p>
                )}
              </section>
            </div>
            {wallet && !wallet.gatewayAvailable && !salon.suspended && (
              <Notice>درگاه پرداخت مشتریان در حال حاضر در دسترس نیست.</Notice>
            )}
            <Activity wallet={wallet} tab={tab} setTab={setTab} show={setDetail} />
            {wallet && detail && (
              <Details
                detail={detail}
                wallet={wallet}
                path={path}
                linksEnabled={linksEnabled}
                close={() => setDetail(null)}
              />
            )}
            {wallet &&
              !readonly &&
              (action === 'add' ||
                action === 'addBeforeWithdrawal' ||
                (action && typeof action === 'object' && action.kind === 'edit')) && (
                <AccountForm
                  accounts={wallet.accounts}
                  account={typeof action === 'object' ? action.account : undefined}
                  busy={busy}
                  mutate={mutate}
                  close={close}
                  saved={() => {
                    if (action === 'addBeforeWithdrawal') open('withdraw')
                    else {
                      close()
                      setNotice(typeof action === 'object' ? 'حساب بانکی ویرایش شد.' : 'حساب بانکی اضافه شد.')
                    }
                  }}
                />
              )}
            {wallet && !readonly && (action === 'withdraw' || (action === 'link' && linksEnabled)) && (
              <PaymentForm
                kind={action}
                wallet={wallet}
                busy={busy}
                mutate={mutate}
                close={close}
                done={(createdLinkId) => {
                  close()
                  if (action === 'link') {
                    setTab('links')
                    if (createdLinkId) setDetail({ type: 'link', id: createdLinkId })
                  } else {
                    setTab('withdrawals')
                    setNotice('درخواست برداشت ثبت شد. وضعیت واریز را در «برداشت‌ها» ببینید.')
                  }
                }}
              />
            )}
            {wallet && !readonly && action && typeof action === 'object' && action.kind === 'delete' && (
              <ConfirmDialog
                title="حذف حساب بانکی"
                danger
                busy={busy}
                description={
                  <>
                    حساب {action.account.bank} به نام {action.account.holder} از فهرست حساب‌های برداشت حذف
                    شود؟
                  </>
                }
                preview={<Iban value={action.account.iban} />}
                confirmLabel="حذف حساب"
                onCancel={close}
                onConfirm={async () => {
                  if (await mutate('/accounts/' + action.account.id)) setNotice('حساب بانکی حذف شد.')
                  close()
                }}
              />
            )}
          </>
        )}
        <DepositHistory path={depositPath} salonId={salon.id} {...deposits} settled={deposited} />
      </div>
    </>
  )
}

export default function WalletPage() {
  const { salon } = useDashboard()
  if (!salon || salon.staff) return null
  return <OwnerWallet key={salon.id} salon={salon} />
}
