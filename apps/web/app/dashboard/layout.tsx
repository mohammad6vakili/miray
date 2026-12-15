'use client'

import Link from 'next/link'
import { LogoutButton } from '@/components/LogoutButton'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronsUpDown,
  CircleUserRound,
  Crown,
  Globe2,
  House,
  LogOut,
  Plus,
  Shield,
  Store,
} from 'lucide-react'
import { Brand } from '@/components/Brand'
import { api, persianDigits, type Session, type Salon } from '@/lib/api'
import { Dashboard, Dialog, errorMessage, Loading, Notice } from './shared'
import s from './dashboard.module.css'

const nav = [
  { href: '/dashboard', Icon: House, label: 'خانه' },
  { href: '/dashboard/subscription', Icon: Crown, label: 'اشتراک' },
  { href: '/dashboard/domain', Icon: Globe2, label: 'دامنه' },
  { href: '/dashboard/account', Icon: CircleUserRound, label: 'حساب کاربری' },
]
const storageKey = 'miray:salon'

function remember(id: string) {
  try {
    localStorage.setItem(storageKey, id)
  } catch {
    /* Switching still works in memory. */
  }
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [salonId, setSalonId] = useState('')
  const [switching, setSwitching] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const path = usePathname()
  const pending = useRef(0)

  const refresh = useCallback(async () => {
    const current = ++pending.current
    const next = await api<Session>('/me')
    if (pending.current !== current) return
    let restored = ''
    try {
      restored = localStorage.getItem(storageKey) || ''
    } catch {
      /* Storage is optional. */
    }
    setSalonId((previous) => next.tenantId || previous || restored)
    setError('')
    setSession(next)
  }, [])

  useEffect(() => {
    const update = () => {
      refresh().catch((err) => setError(errorMessage(err)))
    }
    update()
    window.addEventListener('focus', update)
    return () => {
      pending.current++
      window.removeEventListener('focus', update)
    }
  }, [refresh, path])

  const salon = session?.salons.find((x) => x.id === salonId) || session?.salons[0] || null
  // A prepaid successor takes effect on the server even if this tab stays open.
  useEffect(() => {
    if (!salon?.expiresAt) return
    const end = Date.parse(salon.expiresAt)
    if (end <= Date.now()) return
    let timer: number
    function schedule() {
      const left = end - Date.now()
      if (left > 0) timer = window.setTimeout(schedule, Math.min(left + 100, 2_000_000_000))
      else refresh().catch((err) => setError(errorMessage(err)))
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [salon?.id, salon?.expiresAt, refresh])

  const needsSetup = !!session && !salon && path !== '/dashboard/new' && path !== '/dashboard/account'
  const onTenantNew = !!session?.tenantId && path === '/dashboard/new'
  useEffect(() => {
    if (needsSetup) router.replace('/dashboard/new' + window.location.search)
    if (onTenantNew) router.replace('/dashboard')
  }, [needsSetup, onTenantNew, router])

  if (!session || needsSetup || onTenantNew) {
    return (
      <main className={s.shell}>
        <div className={s.center}>
          {error ? (
            <div className={s.stack}>
              <Notice kind="error">{error}</Notice>
              <button className={s.secondary} onClick={() => window.location.reload()}>
                تلاش دوباره
              </button>
            </div>
          ) : (
            <Loading />
          )}
        </div>
      </main>
    )
  }

  const { salons, user, tenantId } = session
  const saveSalon = (next: Salon) => {
    pending.current++
    setSession((prev) =>
      !prev
        ? prev
        : {
            ...prev,
            salons: prev.salons.some((x) => x.id === next.id)
              ? prev.salons.map((x) => (x.id === next.id ? next : x))
              : [...prev.salons, next],
          },
    )
    setSalonId(next.id)
    remember(next.id)
  }
  const saveName = (name: string) => {
    pending.current++
    setSession((prev) => (prev ? { ...prev, user: { ...prev.user, name } } : prev))
  }

  const newSalon = path === '/dashboard/new'
  const context = { ...session, salon, saveSalon, saveName, refresh }
  const profile = (
    <Link href="/dashboard/account" className={s.row}>
      <span className={s.icon}>
        <CircleUserRound size={23} />
      </span>
      <div className={s.grow}>
        <strong className={s.truncate}>{user.name || 'حساب من'}</strong>
        <span className={s.subtle}>
          <bdi dir="ltr">{persianDigits(user.phone)}</bdi>
        </span>
      </div>
    </Link>
  )
  const logoutButton = (
    <LogoutButton className={s.logout} redirectTo={tenantId ? '/login' : '/'} aria-label="خروج از حساب">
      <LogOut size={18} />
      خروج از حساب
    </LogoutButton>
  )

  return (
    <Dashboard.Provider value={context}>
      <div className={s.shell}>
        {salon && !newSalon ? (
          <aside className={s.sidebar}>
            <Link href={tenantId ? '/dashboard' : '/'} className={s.brand} aria-label="میرای">
              <Brand />
            </Link>
            <button className={s.switcher} onClick={() => setSwitching(true)}>
              <span className={s.icon + ' ' + s.rose}>
                <Store size={21} />
              </span>
              <div className={s.grow}>
                <strong className={s.truncate}>{salon.name}</strong>
                <span dir="ltr" className={s.subtle + ' ' + s.truncate}>
                  <bdi>{salon.slug}.getmiray.ir</bdi>
                </span>
              </div>
              <ChevronsUpDown size={16} aria-hidden />
            </button>
            <nav className={s.nav} aria-label="پنل سالن">
              {nav.map(({ href, label, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className={s.navLink}
                  aria-current={path === href ? 'page' : undefined}
                >
                  <Icon size={21} strokeWidth={1.8} />
                  {label}
                </Link>
              ))}
            </nav>
            <div className={s.foot}>
              {user.isAdmin && (
                <Link className={s.navLink} href="/admin">
                  <Shield size={20} />
                  مدیریت میرای
                </Link>
              )}
              <div>{profile}</div>
              {logoutButton}
            </div>
          </aside>
        ) : (
          <header className={s.simpleHeader}>
            <Link href={salon ? '/dashboard' : '/'} aria-label="میرای">
              <Brand />
            </Link>
            <div className={s.row}>
              {profile}
              {logoutButton}
            </div>
          </header>
        )}

        <main className={salon && !newSalon ? s.content : s.simple}>
          <div className={s.container}>
            {salon?.suspended && !newSalon && (
              <div className={s.suspended}>
                <Notice kind="error">
                  دسترسی این سالن موقتاً محدود است. <Link href="/contact">تماس با تیم میرای</Link>
                </Notice>
              </div>
            )}
            <div key={salon?.id}>{children}</div>
          </div>
        </main>

        {switching && (
          <Dialog title={tenantId ? 'سالن شما' : 'انتخاب سالن'} close={() => setSwitching(false)}>
            <div className={s.stack}>
              {salons.map((item) => (
                <button
                  key={item.id}
                  className={s.listButton}
                  aria-pressed={item.id === salon?.id}
                  onClick={() => {
                    setSwitching(false)
                    router.push('/dashboard')
                    setSalonId(item.id)
                    remember(item.id)
                  }}
                >
                  <Store size={20} />
                  <span className={s.grow}>
                    <b>{item.name}</b>
                    <span className={s.subtle}>
                      <bdi>{item.slug}.getmiray.ir</bdi>
                    </span>
                  </span>
                  {item.id === salon?.id && <Check size={18} />}
                </button>
              ))}
              {!tenantId && (
                <Link href="/dashboard/new" className={s.secondary} onClick={() => setSwitching(false)}>
                  <Plus size={19} /> افزودن سالن
                </Link>
              )}
            </div>
          </Dialog>
        )}
      </div>
    </Dashboard.Provider>
  )
}
