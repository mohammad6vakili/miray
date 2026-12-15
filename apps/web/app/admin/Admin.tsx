'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  CircleUserRound,
  Globe,
  LayoutGrid,
  LogOut,
  Menu,
  MessagesSquare,
  RefreshCw,
  Store,
  Users,
  PhoneCall,
  WalletCards,
} from 'lucide-react'
import { api, ApiError, type AdminData } from '@/lib/api'
import { Brand } from '@/components/Brand'
import { date, number, Alert, Dialog } from './ui'
import { Records, Overview, type RecordView, type Detail } from './Records'
import { Actions } from './Actions'
import styles from './admin.module.css'

const views = [
  { key: 'home', label: 'نمای کلی', Icon: LayoutGrid },
  { key: 'salons', label: 'سالن‌ها', Icon: Store },
  { key: 'users', label: 'کاربران', Icon: Users },
  { key: 'payments', label: 'تراکنش‌ها', Icon: WalletCards },
  { key: 'consultations', label: 'درخواست‌های مشاوره', Icon: PhoneCall },
  { key: 'domains', label: 'دامنه‌ها', Icon: Globe },
  { key: 'tickets', label: 'پیام‌ها', Icon: MessagesSquare },
] as const
type View = RecordView | 'home'

export function Admin() {
  const params = useSearchParams()
  const router = useRouter()
  const tab = params.get('tab')
  const page = views.find((view) => view.key === (tab === 'demos' ? 'consultations' : tab)) ?? views[0]
  const [data, setData] = useState<AdminData>()
  const [detail, setDetail] = useState<Detail>()
  const [issue, setIssue] = useState('')
  const [denied, setDenied] = useState(false)
  const [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const refresh = useCallback(async () => {
    setBusy(true)
    setIssue('')
    try {
      setData(await api<AdminData>('/admin'))
    } catch (error) {
      setData(undefined)
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/login?next=/admin')
        return
      }
      if (error instanceof ApiError && error.status === 403) {
        setDenied(true)
      } else {
        setIssue('دریافت اطلاعات ممکن نشد. اتصال خود را بررسی کنید.')
      }
    } finally {
      setBusy(false)
    }
  }, [router])

  useEffect(() => {
    void refresh()
  }, [refresh])
  useEffect(() => {
    setDetail(undefined)
    setNotice('')
  }, [page.key])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  async function logout() {
    setBusy(true)
    try {
      await api('/auth/logout', 'POST')
      window.location.replace('/login')
    } catch {
      setBusy(false)
    }
  }

  async function update(path: string, changes: object, message: string) {
    setSaving(true)
    try {
      await api('/admin/' + path, 'PATCH', changes)
      setDetail(undefined)
      setNotice(message)
      await refresh()
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        setDetail(undefined)
        await refresh()
        return
      }
    } finally {
      setSaving(false)
    }
  }

  if (!data)
    return (
      <main className={styles.center}>
        <Link href="/">
          <Brand />
        </Link>
        {denied ? (
          <>
            <h1>دسترسی به این صفحه محدود است</h1>
            <p>این بخش فقط برای مدیران میرای است.</p>
            <Link className={styles.primary} href="/dashboard">
              رفتن به پنل سالن
            </Link>
            <button className={styles.link} disabled={busy} onClick={logout}>
              خروج از حساب
            </button>
          </>
        ) : issue ? (
          <>
            <Alert>{issue}</Alert>
            <button type="button" className={styles.secondary} onClick={refresh}>
              تلاش دوباره
            </button>
          </>
        ) : (
          <p role="status">در حال بارگذاری…</p>
        )}
      </main>
    )

  const pending: Partial<Record<View, number>> = {
    tickets: data.tickets.filter((t) => !t.reply).length,
    domains: data.salons.filter((s) => s.domainStatus === 'pending').length,
    consultations: data.demos.filter((d) => !d.done).length,
  }
  const sections = views.map(({ key, label, Icon }) => (
    <Link
      key={key}
      href={key === 'home' ? '/admin' : '/admin?tab=' + key}
      aria-current={key === page.key ? 'page' : undefined}
      onClick={() => setMenuOpen(false)}
    >
      <Icon size={19} strokeWidth={1.8} />
      {label}
      {!!pending[key] && <span aria-label="نیازمند بررسی">{number(pending[key]!)}</span>}
    </Link>
  ))

  return (
    <div className={styles.shell}>
      <aside className={styles.aside}>
        <div className={styles.brand}>
          <button
            type="button"
            className={styles.iconButton + ' ' + styles.menuButton}
            aria-label="فهرست مدیریت"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
          <Link href="/" aria-label="سایت میرای">
            <Brand />
          </Link>
          <span>مدیریت</span>
        </div>
        <nav aria-label="مدیریت میرای" className={styles.nav}>
          {sections}
        </nav>
        <div className={styles.account}>
          <Link href="/dashboard" title="پنل سالن" aria-label="پنل سالن">
            <CircleUserRound size={20} />
            <span>پنل سالن</span>
            <ChevronLeft size={15} />
          </Link>
          <button type="button" disabled={busy} onClick={logout} title="خروج" aria-label="خروج از حساب">
            <LogOut size={19} />
            <span>خروج از حساب</span>
          </button>
        </div>
      </aside>
      <main className={styles.main} aria-busy={busy}>
        <header className={styles.title}>
          <h1>{page.label}</h1>
          <span>
            <CalendarDays size={17} />
            {date(new Date().toISOString())}
          </span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="به‌روزرسانی اطلاعات"
            title="به‌روزرسانی اطلاعات"
            onClick={refresh}
            disabled={busy}
          >
            <RefreshCw size={17} />
          </button>
        </header>
        {notice && (
          <div className={styles.notice}>
            <Alert success>{notice}</Alert>
          </div>
        )}
        {page.key === 'home' ? (
          <Overview data={data} open={setDetail} />
        ) : (
          <Records
            key={params.toString()}
            initialFilter={params.get('filter') ?? undefined}
            view={page.key}
            data={data}
            open={setDetail}
          />
        )}
      </main>
      {menuOpen && (
        <Dialog title="بخش‌های مدیریت" onClose={() => setMenuOpen(false)} busy={false}>
          <nav aria-label="مدیریت میرای" className={styles.nav}>
            {sections}
          </nav>
        </Dialog>
      )}
      {detail && (
        <Actions
          key={detail.type + detail.id}
          data={data}
          detail={detail}
          open={setDetail}
          busy={busy || saving}
          onClose={() => setDetail(undefined)}
          update={update}
        />
      )}
    </div>
  )
}
