'use client'

import Link from 'next/link'
import { LogoutButton } from '@/components/LogoutButton'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CalendarDays,
  ChevronLeft,
  CircleUserRound,
  Globe,
  LayoutGrid,
  LogOut,
  Menu,
  MessagesSquare,
  Plus,
  RefreshCw,
  Store,
  Users,
  PhoneCall,
  Wallet,
  WalletCards,
} from 'lucide-react'
import { api, ApiError, onSessionChange, type AuthState, type AdminData } from '@/lib/api'
import { MobileSheets } from '@/components/Modal'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from '@/components/Brand'
import { BackLink } from '@/components/BackLink'
import { SalonWizard } from '../dashboard/new/SalonWizard'
import { SidebarMenu } from '@/components/SidebarMenu'
import { AdminSkeleton } from './AdminSkeleton'
import { Skeleton } from '@/components/Skeleton'
import { date, Alert, Dialog } from './ui'
import { Records, Overview, type RecordView, type Detail } from './Records'
import { Actions } from './Actions'
import { WalletPanel } from './WalletPanel'
import styles from './admin.module.css'

type View = RecordView | 'home' | 'wallet'
const overview = { key: 'home', title: 'نمای کلی', href: '/admin', Icon: LayoutGrid } as const
const sections = [
  {
    id: 'platform',
    title: 'مدیریت پلتفرم',
    links: [
      { key: 'salons', title: 'سالن‌ها', Icon: Store },
      { key: 'users', title: 'کاربران', Icon: Users },
      { key: 'domains', title: 'دامنه‌ها', Icon: Globe },
    ],
  },
  {
    id: 'finance',
    title: 'امور مالی',
    links: [
      { key: 'payments', title: 'تراکنش‌ها', Icon: WalletCards },
      { key: 'wallet', title: 'کیف پول سالن‌ها', Icon: Wallet },
    ],
  },
  {
    id: 'contact',
    title: 'ارتباط با مشتریان',
    links: [
      { key: 'consultations', title: 'درخواست‌های مشاوره', Icon: PhoneCall },
      { key: 'tickets', title: 'پیام‌های سایت', Icon: MessagesSquare },
    ],
  },
] as const
const menuGroups = sections.map((group) => ({
  ...group,
  links: group.links.map((link) => ({ ...link, href: '/admin?tab=' + link.key })),
}))
const views = menuGroups.flatMap((group) => group.links)

export function Admin({ suffix }: { suffix: string }) {
  return (
    <MobileSheets.Provider value={true}>
      <AdminPanel suffix={suffix} />
    </MobileSheets.Provider>
  )
}

function AdminPanel({ suffix }: { suffix: string }) {
  const params = useSearchParams()
  const router = useRouter()
  const tab = params.get('tab')
  const page = views.find((view) => view.key === (tab === 'demos' ? 'consultations' : tab)) ?? overview
  const [data, setData] = useState<AdminData>()
  const [trail, setTrail] = useState<Detail[]>([])
  const detail = trail.at(-1)
  const creating = page.key === 'salons' && params.get('create') === '1'
  const salonDetail = page.key === 'salons' && !creating ? params.get('detail') : null
  const [issue, setIssue] = useState('')
  const [denied, setDenied] = useState(false)
  const [busy, setBusy] = useState(true)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const request = ++sequence.current
    setBusy(true)
    setIssue('')
    try {
      const next = await api<AdminData>('/admin')
      if (request !== sequence.current) return
      setDenied(false)
      setData(next)
    } catch (error) {
      if (request !== sequence.current) return
      setData(undefined)
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search))
        return
      }
      if (error instanceof ApiError && error.status === 403) {
        setDenied(true)
      } else {
        setIssue('دریافت اطلاعات ممکن نشد. اتصال خود را بررسی کنید.')
      }
    } finally {
      if (request === sequence.current) setBusy(false)
    }
  }, [router])

  useEffect(() => {
    void refresh()
    const unsubscribe = onSessionChange(() => {
      setData(undefined)
      setDenied(false)
      setTrail([])
      setMenuOpen(false)
      setNotice('')
      void refresh()
    })
    return () => {
      sequence.current++
      unsubscribe()
    }
  }, [refresh])
  useEffect(() => {
    // Recheck the role after a long absence without replacing a form the admin is editing.
    if (!data) return
    const controller = new AbortController()
    const checkSession = async () => {
      const current = sequence.current
      try {
        const session = await api<AuthState>('/me', 'GET', undefined, controller.signal)
        if ('user' in session && session.user.isAdmin) return
      } catch (err) {
        if (!(err instanceof ApiError) || ![401, 403, 404].includes(err.status)) return
      }
      if (current !== sequence.current || controller.signal.aborted) return
      setData(undefined)
      setTrail([])
      setMenuOpen(false)
      void refresh()
    }
    window.addEventListener('focus', checkSession)
    return () => {
      controller.abort()
      window.removeEventListener('focus', checkSession)
    }
  }, [data, refresh])

  useEffect(() => {
    setTrail(salonDetail ? [{ type: 'salons', id: salonDetail }] : [])
  }, [page.key, salonDetail, creating])
  useEffect(() => {
    setNotice('')
  }, [page.key])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  function openDetail(next: Detail) {
    setTrail((items) => {
      const index = items.findIndex(({ type, id }) => type === next.type && id === next.id)
      return index < 0 ? [...items, next] : items.slice(0, index + 1)
    })
  }

  function closeDetails() {
    setTrail([])
    if (salonDetail) router.replace(page.href, { scroll: false })
  }

  async function update(path: string, changes: object, message: string) {
    setSaving(true)
    try {
      await api('/admin/' + path, 'PATCH', changes)
      closeDetails()
      setNotice(message)
      await refresh()
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 409].includes(error.status)) {
        closeDetails()
        await refresh()
        return
      }
    } finally {
      setSaving(false)
    }
  }

  if (!data && !denied && !issue) return <AdminSkeleton overview={page.key === 'home'} />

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
            <LogoutButton className={styles.link} disabled={busy} redirectTo="/login">
              خروج از حساب
            </LogoutButton>
          </>
        ) : (
          <>
            <Alert>{issue}</Alert>
            <button type="button" className={styles.secondary} onClick={refresh}>
              تلاش دوباره
            </button>
          </>
        )}
      </main>
    )

  const pending: Partial<Record<View, number>> = {
    wallet: data.walletPending,
    tickets: data.tickets.filter((t) => !t.reply).length,
    domains: data.salons.filter((s) => s.domainStatus === 'pending').length,
    consultations: data.demos.filter((d) => !d.done).length,
  }
  const menu = {
    label: 'مدیریت میرای',
    home: overview,
    current: page.href,
    groups: menuGroups.map((group) => ({
      ...group,
      links: group.links.map((link) => ({
        ...link,
        pending: pending[link.key],
      })),
    })),
  }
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
        <SidebarMenu {...menu} className={styles.nav} scrollable />
        <div className={styles.account}>
          <Link href="/dashboard/account" title="حساب کاربری" aria-label="حساب کاربری">
            <CircleUserRound size={20} />
            <span>حساب کاربری</span>
            <ChevronLeft size={15} />
          </Link>
          <LogoutButton disabled={busy} redirectTo="/login" title="خروج" aria-label="خروج از حساب">
            <LogOut size={19} />
            <span>خروج از حساب</span>
          </LogoutButton>
        </div>
        <AppVersion className={styles.version} />
      </aside>
      <main className={styles.main} aria-busy={busy}>
        <header className={styles.title}>
          {creating && <BackLink href={page.href} label="بازگشت به فهرست سالن‌ها" />}
          <h1>{creating ? 'ایجاد سالن' : page.title}</h1>
          {page.key === 'salons' && !creating && (
            <Link className={styles.primary} href="/admin?tab=salons&create=1">
              <Plus size={17} aria-hidden /> ایجاد سالن
            </Link>
          )}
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
            {busy ? <Skeleton width={17} height={17} radius="50%" /> : <RefreshCw size={17} />}
          </button>
        </header>
        {notice && !creating && (
          <div className={styles.notice}>
            <Alert success>{notice}</Alert>
          </div>
        )}
        {creating ? (
          <SalonWizard
            key={params.get('user')}
            mode="admin"
            suffix={suffix}
            data={data}
            initialPhone={data.users.find((user) => user.id === params.get('user'))?.phone}
            refresh={refresh}
            onCreated={(salon) => {
              setNotice('«' + salon.name + '» با موفقیت ثبت شد.')
              router.replace(page.href)
              void refresh()
            }}
          />
        ) : page.key === 'home' ? (
          <Overview data={data} open={openDetail} />
        ) : page.key === 'wallet' ? (
          <WalletPanel
            key={params.toString()}
            data={data}
            salonId={params.get('salon')}
            fromSalon={params.get('from') === 'salons'}
            initialView={params.get('view') === 'balances' ? 'balances' : 'withdrawals'}
            pendingOnly={params.get('filter') === 'pending'}
            update={update}
            busy={busy || saving}
            refresh={refresh}
          />
        ) : (
          <Records
            key={params.toString()}
            initialFilter={params.get('filter') ?? undefined}
            view={page.key}
            data={data}
            open={openDetail}
          />
        )}
      </main>
      {menuOpen && (
        <Dialog
          className="sidebar-scroll"
          title="بخش‌های مدیریت"
          onClose={() => setMenuOpen(false)}
          busy={false}
        >
          <SidebarMenu {...menu} close={() => setMenuOpen(false)} />
          <AppVersion className={styles.version} />
        </Dialog>
      )}
      {detail && !creating && (
        <Actions
          key={detail.type + detail.id}
          data={data}
          detail={detail}
          open={openDetail}
          busy={busy || saving}
          back={trail.length > 1 ? () => setTrail((items) => items.slice(0, -1)) : undefined}
          onClose={closeDetails}
          update={update}
        />
      )}
    </div>
  )
}
