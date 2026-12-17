'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowUpLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronsUpDown,
  CircleUserRound,
  Crown,
  Ellipsis,
  Globe2,
  House,
  LogOut,
  MessageSquareText,
  Plus,
  Shield,
  Store,
  X,
} from 'lucide-react'
import { Brand } from '@/components/Brand'
import { LogoutButton } from '@/components/LogoutButton'
import { Modal } from '@/components/Modal'
import { persianDigits, type Salon } from '@/lib/api'
import { Avatar } from './account/Avatar'
import { useSmsBalance } from './sms/Balance'
import { Dialog, fa, isActive, Notice, planName, useDashboard } from './shared'
import s from './dashboard.module.css'
import f from './AppFrame.module.css'

const pages = [
  { href: '/dashboard', Icon: House, title: 'خانه', short: 'خانه' },
  { href: '/dashboard/subscription', Icon: Crown, title: 'اشتراک و تمدید', short: 'اشتراک' },
  { href: '/dashboard/sms', Icon: MessageSquareText, title: 'پنل پیامک', short: 'پیامک' },
  { href: '/dashboard/domain', Icon: Globe2, title: 'دامنه سالن', short: 'دامنه' },
]

function Navigation({ more }: { more: () => void }) {
  const path = usePathname()
  const { tenantId } = useDashboard()
  const account = path === '/dashboard/account'
  return (
    <aside className={f.sidebar}>
      <Link href={tenantId ? '/dashboard' : '/'} className={f.brand} aria-label="میرای">
        <Brand />
      </Link>
      <nav className={f.nav} aria-label="پنل سالن">
        <span className={f.section}>مدیریت سالن</span>
        {pages.map(({ href, title, short, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
            <Icon size={20} strokeWidth={1.8} />
            <span className={f.desktop}>{title}</span>
            <span className={f.compact}>{short}</span>
          </Link>
        ))}
        <span className={f.section}>حساب من</span>
        <Link href="/dashboard/account" className={f.desktop} aria-current={account ? 'page' : undefined}>
          <CircleUserRound size={20} strokeWidth={1.8} /> حساب کاربری
        </Link>
        {!tenantId && (
          <Link
            href="/dashboard/new"
            className={f.desktop}
            aria-current={path === '/dashboard/new' ? 'page' : undefined}
          >
            <Plus size={20} /> افزودن سالن
          </Link>
        )}
        <button
          type="button"
          className={f.compact}
          onClick={more}
          aria-haspopup="dialog"
          data-active={account || path === '/dashboard/new'}
        >
          <Ellipsis size={22} /> بیشتر
        </button>
      </nav>
      {!tenantId && (
        <Link href="/docs" target="_blank" rel="noopener" className={f.guide}>
          <img src="/photos/studio-menu.webp" alt="" width={560} height={373} />
          <span>
            راهنمای میرای <ArrowUpLeft size={17} />
          </span>
        </Link>
      )}
    </aside>
  )
}

function membership(salon: Salon) {
  if (salon.suspended) return 'سالن تعلیق شده'
  if (isActive(salon)) return 'پلن ' + planName(salon.plan)
  return salon.plan ? 'اشتراک منقضی' : 'بدون اشتراک'
}

function Toolbar({ profile, switchSalon }: { profile: () => void; switchSalon: () => void }) {
  const { salon, user } = useDashboard()
  const { account, error } = useSmsBalance()
  const displayName = user.name || persianDigits(user.phone)
  const count = account && !error ? fa(account.total) : error ? '—' : '…'
  return (
    <header className={f.toolbar}>
      <div className={f.toolbarInner}>
        {salon ? (
          <button className={f.salon} type="button" aria-haspopup="dialog" onClick={switchSalon}>
            <span className={f.store}>
              <Store size={21} />
            </span>
            <span className={f.identity}>
              <strong>{salon.name}</strong>
              <small className={f.desktop}>
                <bdi dir="ltr">{salon.slug}.getmiray.ir</bdi>
              </small>
              <small className={f.compact}>
                <Crown size={14} />
                {membership(salon)}
              </small>
            </span>
            <ChevronsUpDown size={16} />
          </button>
        ) : (
          <Link href={user.isAdmin ? '/admin' : '/'} aria-label="میرای" className={f.logo}>
            <Brand />
          </Link>
        )}
        {salon && (
          <>
            <Link href="/dashboard/subscription" className={f.plan}>
              <Crown size={18} />
              {membership(salon)}
            </Link>
            <Link
              href="/dashboard/sms"
              className={f.credit}
              aria-label={'موجودی پیامک، ' + count + ' پیامک، مدیریت شارژ'}
            >
              <MessageSquareText size={18} />
              <span>{count} پیامک</span>
              {!salon.suspended && <Plus size={16} />}
            </Link>
          </>
        )}
        <button
          className={f.profile}
          type="button"
          onClick={profile}
          aria-haspopup="dialog"
          aria-label={'منوی کاربر، ' + displayName}
        >
          <Avatar user={user} size={38} />
          <span className={f.identity}>
            <strong>
              <bdi>{displayName}</bdi>
            </strong>
            <small>{user.isAdmin ? 'مدیر میرای' : salon ? 'مدیر سالن' : 'حساب من'}</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </div>
    </header>
  )
}

function ProfileMenu({ close, switchSalon }: { close: () => void; switchSalon: () => void }) {
  const { salon, tenantId, user } = useDashboard()
  return (
    <Modal titleId="profile-menu-title" busy={false} className={f.profileMenu} onClose={close}>
      <div className={f.userInfo}>
        <Avatar user={user} size={46} />
        <span className={f.identity}>
          <strong id="profile-menu-title">{user.name || 'حساب من'}</strong>
          <small>
            <bdi dir="ltr">{persianDigits(user.phone)}</bdi>
          </small>
        </span>
        <button type="button" className={s.close} aria-label="بستن" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className={f.options}>
        <Link href="/dashboard/account" onClick={close}>
          <CircleUserRound size={19} />
          حساب کاربری
          <ChevronLeft size={16} />
        </Link>
        {user.isAdmin && (
          <Link href="/admin" onClick={close}>
            <Shield size={19} />
            مدیریت میرای
            <ChevronLeft size={16} />
          </Link>
        )}
        {salon && !tenantId && (
          <button type="button" onClick={switchSalon}>
            <Store size={19} />
            انتخاب سالن
            <ChevronLeft size={16} />
          </button>
        )}
        {!tenantId && !user.isAdmin && (
          <Link href="/dashboard/new" onClick={close}>
            <Plus size={19} />
            {salon ? 'افزودن سالن' : 'ساخت سالن'}
            <ChevronLeft size={16} />
          </Link>
        )}
        {!tenantId && (
          <Link href="/docs" target="_blank" rel="noopener" onClick={close}>
            <BookOpen size={19} />
            راهنمای میرای
            <ArrowUpLeft size={16} />
          </Link>
        )}
        <LogoutButton className={f.logout} redirectTo={tenantId ? '/login' : '/'}>
          <LogOut size={18} />
          خروج از حساب
        </LogoutButton>
      </div>
    </Modal>
  )
}

function SalonPicker({ select, close }: { select: (id: string) => void; close: () => void }) {
  const { salon, salons, tenantId } = useDashboard()
  return (
    <Dialog title={tenantId ? 'سالن شما' : 'انتخاب سالن'} close={close}>
      <div className={s.stack}>
        {salons.map((item) => (
          <button
            key={item.id}
            className={s.listButton}
            aria-pressed={item.id === salon?.id}
            onClick={() => {
              close()
              select(item.id)
            }}
          >
            <Store size={20} />
            <span className={s.grow}>
              <b>{item.name}</b>
              <span className={s.subtle}>
                <bdi dir="ltr">{item.slug}.getmiray.ir</bdi>
              </span>
              <span className={s.subtle}>{membership(item)}</span>
            </span>
            {item.id === salon?.id && <Check size={18} />}
          </button>
        ))}
        {!tenantId && (
          <Link href="/dashboard/new" className={s.secondary} onClick={close}>
            <Plus size={19} /> افزودن سالن
          </Link>
        )}
      </div>
    </Dialog>
  )
}

export function AppFrame({
  children,
  selectSalon,
}: {
  children: ReactNode
  selectSalon: (id: string) => void
}) {
  const { salon } = useDashboard()
  const path = usePathname()
  const [menu, setMenu] = useState<'profile' | 'salon' | null>(null)
  useEffect(() => setMenu(null), [path])
  const profile = () => setMenu('profile')
  const switchSalon = () => setMenu('salon')
  const close = () => setMenu(null)
  return (
    <div className={s.shell + ' ' + f.frame} data-standalone={!salon}>
      {salon && <Navigation more={profile} />}
      <Toolbar profile={profile} switchSalon={switchSalon} />
      <main className={f.main}>
        {salon?.suspended && path !== '/dashboard/new' && (
          <div className={s.suspended}>
            <Notice kind="error">
              دسترسی این سالن موقتاً محدود است. <Link href="/contact">تماس با تیم میرای</Link>
            </Notice>
          </div>
        )}
        {children}
      </main>
      {menu === 'profile' && <ProfileMenu close={close} switchSalon={switchSalon} />}
      {menu === 'salon' && <SalonPicker close={close} select={selectSalon} />}
    </div>
  )
}
