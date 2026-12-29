'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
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
  Settings2,
  Shield,
  Store,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from '@/components/Brand'
import { LogoutButton } from '@/components/LogoutButton'
import { Modal } from '@/components/Modal'
import { persianDigits, staffRoleLabels, type Salon } from '@/lib/api'
import { Avatar } from './account/Avatar'
import { useSmsBalance } from './sms/Balance'
import { Dialog, fa, isActive, Notice, planName, useDashboard } from './shared'
import s from './dashboard.module.css'
import f from './AppFrame.module.css'

const home = { href: '/dashboard', Icon: House, title: 'خانه', short: 'خانه' }
const staff = { href: '/dashboard/staff', Icon: UsersRound, title: 'کارکنان', short: 'کارکنان' }
const program = { ...home, title: 'برنامهٔ من', short: 'برنامه من' }
const settings = { href: '/dashboard/settings', Icon: Settings2, title: 'سالن و شعبه‌ها' }
const subscription = {
  href: '/dashboard/subscription',
  Icon: Crown,
  title: 'اشتراک و تمدید',
  short: 'اشتراک',
}
const wallet = { href: '/dashboard/wallet', Icon: Wallet, title: 'کیف پول' }
const sms = { href: '/dashboard/sms', Icon: MessageSquareText, title: 'پنل پیامک', short: 'پیامک' }
const domain = { href: '/dashboard/domain', Icon: Globe2, title: 'دامنه سالن', short: 'دامنه' }
const account = { href: '/dashboard/account', Icon: CircleUserRound, title: 'حساب کاربری', short: 'حساب' }
const addSalon = { href: '/dashboard/new', Icon: Plus, title: 'ساخت سالن خودم' }

type SidebarItem = { href: string; title: string; Icon: LucideIcon }

function SidebarLink({ href, title, Icon }: SidebarItem) {
  const path = usePathname()
  return (
    <Link href={href} aria-current={path === href ? 'page' : undefined}>
      <Icon size={18} strokeWidth={1.8} /> {title}
    </Link>
  )
}

function SidebarGroup({ id, title, links }: { id: string; title: string; links: SidebarItem[] }) {
  const { user } = useDashboard()
  const preference = `miray:sidebar:${user.id}:${id}`
  const list = useRef<HTMLDivElement>(null)
  const path = usePathname()
  const active = links.some(({ href }) => href === path)
  const [expanded, setExpanded] = useState(true)

  // Temporarily reveal the destination without changing the user's saved preference.
  useLayoutEffect(() => {
    try {
      setExpanded(active || localStorage.getItem(preference) !== 'collapsed')
    } catch {
      if (active) setExpanded(true)
    }
  }, [active, path, preference])

  function revealActiveLink() {
    if (active && expanded)
      list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }
  useEffect(revealActiveLink, [active, expanded, path])

  function toggle() {
    setExpanded(!expanded)
    try {
      if (expanded) localStorage.setItem(preference, 'collapsed')
      else localStorage.removeItem(preference)
    } catch {
      // The menu still works when the browser blocks storage.
    }
  }

  return (
    <div className={f.group}>
      <button
        type="button"
        aria-controls={'sidebar-' + id}
        aria-expanded={expanded}
        data-active={active}
        onClick={toggle}
      >
        {title}
        <ChevronDown size={15} />
      </button>
      <div
        id={'sidebar-' + id}
        className={f.groupPanel}
        ref={list}
        inert={!expanded}
        onTransitionEnd={(event) => {
          // The sidebar may not have enough room to scroll until the panel finishes expanding.
          if (event.propertyName === 'grid-template-rows') revealActiveLink()
        }}
      >
        <div>
          {links.map((item) => (
            <SidebarLink key={item.href} {...item} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Navigation({ more }: { more: () => void }) {
  const path = usePathname()
  const { tenantId, salon, canCreate } = useDashboard()
  const member = salon?.staff
  const teamLinks = member?.role === 'member' ? [] : [staff]
  const mobileTabs = member ? [program, ...teamLinks, account] : [home, staff, subscription, sms]
  return (
    <aside className={f.sidebar}>
      <Link href={tenantId ? '/dashboard' : '/'} className={f.brand} aria-label="میرای">
        <Brand />
      </Link>
      <nav className={f.nav} aria-label="پنل سالن">
        <SidebarLink {...(member ? program : home)} />
        <div className={f.groups}>
          {member ? (
            teamLinks.map((item) => <SidebarLink key={item.href} {...item} />)
          ) : (
            <SidebarGroup
              id="salon"
              title="مدیریت سالن"
              links={[settings, staff, wallet, subscription, sms, domain]}
            />
          )}
          <SidebarGroup id="account" title="حساب من" links={canCreate ? [account, addSalon] : [account]} />
        </div>
      </nav>
      <AppVersion className={f.version} />
      <nav
        className={f.mobileNav}
        aria-label="پنل سالن"
        style={{ gridTemplateColumns: `repeat(${mobileTabs.length + 1}, minmax(0, 1fr))` }}
      >
        {mobileTabs.map(({ href, short, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
            <Icon size={22} strokeWidth={1.8} /> {short}
          </Link>
        ))}
        <button
          type="button"
          onClick={more}
          aria-haspopup="dialog"
          data-active={!mobileTabs.some(({ href }) => path === href)}
        >
          <Ellipsis size={22} /> بیشتر
        </button>
      </nav>
    </aside>
  )
}

function membership(salon: Salon) {
  if (salon.staff) return staffRoleLabels[salon.staff.role]
  if (salon.suspended) return 'سالن تعلیق شده'
  if (isActive(salon)) return 'پلن ' + planName(salon.plan)
  return salon.plan ? 'اشتراک منقضی' : 'بدون اشتراک'
}

function SalonIcon({ salon }: { salon: Salon }) {
  return (
    <span className={f.store}>
      {salon.logo ? <img src={salon.logo} alt="" width={42} height={42} /> : <Store size={21} />}
    </span>
  )
}

function Toolbar({ profile, switchSalon }: { profile: () => void; switchSalon: () => void }) {
  const { salon, user, canSwitch } = useDashboard()
  const { account, error } = useSmsBalance()
  const displayName = user.name || salon?.staff?.name || persianDigits(user.phone)
  const count = account && !error ? fa(account.total) : error ? '—' : '…'
  const identity = salon && (
    <>
      <SalonIcon salon={salon} />
      <span className={f.identity}>
        <strong>{salon.name}</strong>
        <small className={f.desktop}>
          <bdi dir="ltr">{salon.slug}.getmiray.ir</bdi>
        </small>
        <small className={f.compact}>
          {salon.staff ? <UsersRound size={14} /> : <Crown size={14} />}
          {membership(salon)}
        </small>
      </span>
    </>
  )
  return (
    <header className={f.toolbar}>
      <div className={f.toolbarInner}>
        {!salon ? (
          <Link href={user.isAdmin ? '/admin' : '/'} aria-label="میرای" className={f.logo}>
            <Brand />
          </Link>
        ) : canSwitch ? (
          <button className={f.salon} type="button" aria-haspopup="dialog" onClick={switchSalon}>
            {identity}
            <ChevronsUpDown size={16} />
          </button>
        ) : salon.staff ? (
          <div className={f.salon}>{identity}</div>
        ) : (
          <Link className={f.salon} href={settings.href} title={settings.title}>
            {identity}
          </Link>
        )}
        {salon && !salon.staff && (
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
          <Avatar user={{ ...user, name: displayName }} size={38} />
          <span className={f.identity}>
            <strong>
              <bdi>{displayName}</bdi>
            </strong>
            <small>
              {user.isAdmin
                ? 'مدیر میرای'
                : salon?.staff
                  ? staffRoleLabels[salon.staff.role]
                  : salon
                    ? 'مالک سالن'
                    : 'حساب من'}
            </small>
          </span>
          <ChevronDown size={16} />
        </button>
      </div>
    </header>
  )
}

function ProfileMenu({ close, switchSalon }: { close: () => void; switchSalon: () => void }) {
  const { salon, tenantId, user, canCreate, canSwitch } = useDashboard()
  return (
    <Modal titleId="profile-menu-title" busy={false} className={f.profileMenu} onClose={close}>
      <div className={f.userInfo}>
        <Avatar user={{ ...user, name: user.name || salon?.staff?.name || '' }} size={46} />
        <span className={f.identity}>
          <strong id="profile-menu-title">{user.name || salon?.staff?.name || 'حساب من'}</strong>
          <small>
            <bdi dir="ltr">{persianDigits(user.phone)}</bdi>
          </small>
        </span>
        <button type="button" className={s.close} aria-label="بستن" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <div className={f.options}>
        {salon &&
          !salon.staff &&
          [wallet, settings, domain].map(({ href, Icon, title }) => (
            <Link key={href} href={href} onClick={close}>
              <Icon size={19} />
              {title}
              <ChevronLeft size={16} />
            </Link>
          ))}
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
        {canSwitch && (
          <button type="button" onClick={switchSalon}>
            <Store size={19} />
            انتخاب سالن
            <ChevronLeft size={16} />
          </button>
        )}
        {canCreate && (
          <Link href="/dashboard/new" onClick={close}>
            <Plus size={19} />
            {addSalon.title}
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
      <AppVersion className={f.version} />
    </Modal>
  )
}

function SalonPicker({ select, close }: { select: (id: string) => void; close: () => void }) {
  const { salon, salons } = useDashboard()
  return (
    <Dialog title="انتخاب سالن" close={close}>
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
            <SalonIcon salon={item} />
            <span className={s.grow}>
              <b>{item.name}</b>
              <span className={s.subtle}>
                <bdi dir="ltr">{item.slug}.getmiray.ir</bdi>
              </span>
              <span className={s.subtle}>
                {item.staff ? membership(item) : 'مالک سالن · ' + membership(item)}
              </span>
            </span>
            {item.id === salon?.id && <Check size={18} />}
          </button>
        ))}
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
  const { salon, canSwitch } = useDashboard()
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
      {canSwitch && menu === 'salon' && <SalonPicker close={close} select={selectSalon} />}
    </div>
  )
}
