'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Clock3, Landmark, Link2, Plus, RefreshCw, Trash2, Wallet } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { api, ApiError, type BankAccount, type Salon, type SalonWallet } from '@/lib/api'
import { errorMessage, fa, handleFailure, Loading, Notice, PageTitle, useDashboard } from '../shared'
import { Activity, Details, type ActivityTab, type Detail } from './Activity'
import { AccountForm, PaymentForm, type Mutation } from './Forms'
import { Iban, money } from './display'
import { useWalletBalance } from './Balance'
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

  const mutate: Mutation = async (route, body) => {
    if (writing.current) return null
    writing.current = true
    reading.current?.abort()
    setLoading(false)
    setBusy(true)
    try {
      const next = await api<SalonWallet & { createdLinkId?: string }>(
        path + route,
        body ? 'POST' : 'DELETE',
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

type Action = 'withdraw' | 'add' | 'addBeforeWithdrawal' | 'link' | BankAccount

function OwnerWallet({ salon }: { salon: Salon }) {
  const path = '/salons/' + salon.id + '/wallet'
  const [action, setAction] = useState<Action | null>(null)
  const { wallet, error, loading, load, mutate, busy } = useWallet(path, !!action)
  const [tab, setTab] = useState<ActivityTab>('all')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [notice, setNotice] = useState('')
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
      <PageTitle
        title="کیف پول سالن"
        description="پرداخت مشتریان از درگاه میرای به این کیف پول واریز می‌شود."
      >
        {linksEnabled && (
          <button className={s.primary + ' ' + w.create} onClick={() => open('link')}>
            <Link2 size={18} /> ساخت لینک پرداخت
          </button>
        )}
      </PageTitle>
      <div className={s.stack}>
        {error && (
          <Notice kind="error">
            {error}{' '}
            <button className={s.textAction} onClick={load} disabled={loading}>
              تلاش دوباره
            </button>
          </Notice>
        )}
        {!wallet && !error && <Loading />}
        {wallet && (
          <>
            {notice && <Notice kind="success">{notice}</Notice>}
            <div className={w.top}>
              <section className={s.panel + ' ' + w.balance}>
                <div className={s.between}>
                  <h2 className={s.row}>
                    <Wallet size={20} /> موجودی قابل برداشت
                  </h2>
                  <button
                    className={w.refresh}
                    aria-label="به‌روزرسانی کیف پول"
                    disabled={loading}
                    onClick={load}
                  >
                    <RefreshCw size={17} className={loading ? s.spin : undefined} />
                  </button>
                </div>
                <div className={w.total} aria-live="polite">
                  <strong>{fa(wallet.available)}</strong> تومان
                </div>
                <div className={w.balanceFoot}>
                  <span>
                    <Clock3 size={16} /> رزرو شده برای برداشت <b>{money(wallet.held)}</b>
                  </span>
                  {!salon.suspended && (
                    <button
                      className={s.secondary}
                      disabled={readonly || !wallet.available}
                      onClick={() => open(wallet.accounts.length ? 'withdraw' : 'addBeforeWithdrawal')}
                    >
                      <ArrowUpRight size={17} /> درخواست برداشت
                    </button>
                  )}
                </div>
              </section>
              <section className={s.panel + ' ' + w.accounts}>
                <div className={s.between}>
                  <h2 className={s.row}>
                    <Landmark size={19} /> حساب‌های بانکی
                  </h2>
                  {!readonly && (
                    <button className={s.textAction} onClick={() => open('add')}>
                      <Plus size={17} /> افزودن حساب
                    </button>
                  )}
                </div>
                {wallet.accounts.length ? (
                  <ul className={w.accountList}>
                    {wallet.accounts.map((account) => (
                      <li key={account.id}>
                        <div className={s.grow}>
                          <strong>{account.bank}</strong> <span>· {account.holder}</span>
                          <Iban value={account.iban} />
                          {pendingAccounts.has(account.id) && (
                            <small className={s.subtle}>تا پایان برداشت، این حساب قابل حذف نیست.</small>
                          )}
                        </div>
                        {!readonly && !pendingAccounts.has(account.id) && (
                          <button
                            className={s.close}
                            onClick={() => open(account)}
                            aria-label={'حذف حساب ' + account.bank + ' به نام ' + account.holder}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>برای دریافت وجه، نام بانک، نام صاحب حساب و شماره شبا را ثبت کنید.</p>
                )}
              </section>
            </div>
            {!wallet.gatewayAvailable && !salon.suspended && (
              <Notice>درگاه پرداخت مشتریان در حال حاضر در دسترس نیست.</Notice>
            )}
            <Activity wallet={wallet} tab={tab} setTab={setTab} show={setDetail} />
            {detail && (
              <Details
                detail={detail}
                wallet={wallet}
                path={path}
                linksEnabled={linksEnabled}
                close={() => setDetail(null)}
              />
            )}
            {!readonly && (action === 'add' || action === 'addBeforeWithdrawal') && (
              <AccountForm
                accounts={wallet.accounts}
                busy={busy}
                mutate={mutate}
                close={close}
                added={() => {
                  if (action === 'addBeforeWithdrawal') open('withdraw')
                  else {
                    close()
                    setNotice('حساب بانکی اضافه شد.')
                  }
                }}
              />
            )}
            {!readonly && (action === 'withdraw' || (action === 'link' && linksEnabled)) && (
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
            {!readonly && action && typeof action === 'object' && (
              <ConfirmDialog
                title="حذف حساب بانکی"
                danger
                busy={busy}
                description={
                  <>
                    حساب {action.bank} به نام {action.holder} از فهرست حساب‌های برداشت حذف شود؟
                  </>
                }
                preview={<Iban value={action.iban} />}
                confirmLabel="حذف حساب"
                onCancel={close}
                onConfirm={async () => {
                  if (await mutate('/accounts/' + action.id)) setNotice('حساب بانکی حذف شد.')
                  close()
                }}
              />
            )}
          </>
        )}
      </div>
    </>
  )
}

export default function WalletPage() {
  const { salon } = useDashboard()
  if (!salon || salon.staff) return null
  return <OwnerWallet key={salon.id} salon={salon} />
}
