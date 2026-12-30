'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  CalendarDays,
  ChevronLeft,
  CircleUserRound,
  Crown,
  Ellipsis,
  Globe2,
  House,
  LogOut,
  MessageSquareText,
  Plus,
  Settings2,
  Store,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react'
import { platformSiteLink } from '@/lib/salon-routes'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from '@/components/Brand'
import { LogoutButton } from '@/components/LogoutButton'
import { Modal } from '@/components/Modal'
import { Skeleton } from '@/components/Skeleton'
import { SidebarMenu, type MenuGroup } from '@/components/SidebarMenu'
import { hasFeature, staffRoleLabels, type Salon } from '@/lib/api'
import { AccountMenu } from './account/AccountMenu'
import { useSmsBalance } from './sms/Balance'
import { useWalletBalance } from './wallet/Balance'
import { fa, isActive, Notice, planName, useDashboard } from './shared'
import s from './dashboard.module.css'
import f from './AppFrame.module.css'

const home = { href: '/dashboard', Icon: House, title: 'خانه', short: 'خانه' }
const staff = { href: '/dashboard/staff', Icon: UsersRound, title: 'کارکنان', short: 'کارکنان' }
const program = { ...home, Icon: CalendarDays, title: 'برنامهٔ من', short: 'برنامه من' }
const settings = { href: '/dashboard/settings', Icon: Settings2, title: 'اطلاعات سالن' }
const branches = { href: '/dashboard/branches', Icon: Store, title: 'شعبه‌ها' }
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
const providerPanel = { href: '/dashboard/provider', Icon: CalendarDays, title: 'پنل خدمت‌دهنده' }

const salonTabs = [home, staff, subscription, sms]
const salonGroups: MenuGroup[] = [
  { id: 'salon', title: 'مدیریت سالن', links: [settings, branches, staff, domain] },
  { id: 'billing', title: 'مالی و اشتراک', links: [wallet, subscription, sms] },
  { id: 'account', title: 'حساب من', links: [account] },
]
const moreGroups = salonGroups.map((group) => ({
  ...group,
  links: group.links.filter((link) => !salonTabs.some((tab) => tab.href === link.href)),
}))

function Navigation({ more }: { more: () => void }) {
  const path = usePathname()
  const { tenantId, salon } = useDashboard()
  const member = salon?.staff
  const workHome = member?.kind === 'provider' ? { ...program, href: providerPanel.href } : program
  const work = member?.role === 'member' ? [workHome] : [workHome, staff]
  const mobileTabs = member ? [...work, account] : salonTabs
  const groups = member
    ? [
        { id: 'work', title: 'کارهای روزانه', links: work },
        { id: 'account', title: 'حساب من', links: [account] },
      ]
    : salonGroups.map((group) =>
        group.id === 'salon' && salon?.provider
          ? { ...group, links: [...group.links, providerPanel] }
          : group,
      )
  return (
    <aside className={f.sidebar}>
      <Link href={tenantId ? '/dashboard' : '/'} className={f.brand} aria-label="میرای">
        <Brand />
      </Link>
      <SidebarMenu
        label="پنل سالن"
        className={f.nav}
        home={member ? undefined : home}
        groups={groups.map((group) =>
          group.id === 'account'
            ? {
                ...group,
                action: (className) => (
                  <LogoutButton className={className} redirectTo={tenantId ? '/login' : '/'}>
                    <LogOut size={18} aria-hidden /> خروج از حساب
                  </LogoutButton>
                ),
              }
            : group,
        )}
        current={path}
        scrollable
      />
      <div className={f.salonFooter}>
        {salon && <SalonIdentity salon={salon} />}
        <AppVersion className={f.version} />
      </div>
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

function salonAddress(salon: Salon, origin?: string) {
  return salon.domain && salon.domainStatus === 'active' && hasFeature(salon, 'domain')
    ? salon.domain
    : origin
      ? new URL(origin).host
      : salon.slug + '.getmiray.ir'
}

function SalonIdentity({ salon }: { salon: Salon }) {
  const { workspaceOrigin } = useDashboard()
  const address = salonAddress(salon, workspaceOrigin)
  const identity = (
    <>
      <SalonIcon salon={salon} />
      <span className={f.identity}>
        <strong title={salon.name}>
          <bdi>{salon.name}</bdi>
        </strong>
        <small dir="ltr" title={address}>
          {address}
        </small>
      </span>
    </>
  )
  if (salon.staff) return <div className={f.salon}>{identity}</div>
  return (
    <Link className={f.salon} href={settings.href} title={settings.title}>
      {identity}
    </Link>
  )
}

function WalletLink() {
  const { balance } = useWalletBalance()
  return (
    <Link className={f.wallet} href={wallet.href} title="مشاهدهٔ کیف پول سالن">
      <span className={f.walletIcon}>
        <Wallet size={20} aria-hidden />
      </span>
      <span className={f.funds}>
        <span>موجودی کیف پول</span>
        <strong aria-busy={balance === undefined}>
          {balance === undefined ? (
            <Skeleton width={65} height={12} />
          ) : balance === null ? (
            'نامشخص'
          ) : (
            <>
              {fa(balance.available)} <small>تومان</small>
            </>
          )}
        </strong>
      </span>
      <ChevronLeft size={16} aria-hidden />
    </Link>
  )
}

function Toolbar() {
  const { salon, user, alternateRoles } = useDashboard()
  const { account: smsAccount, error } = useSmsBalance()
  const count = smsAccount && !error ? fa(smsAccount.total) : error ? '—' : null
  return (
    <header className={f.toolbar}>
      <div className={f.toolbarInner}>
        {(!salon || salon.staff) && (
          <Link
            href={salon ? home.href : user.isAdmin ? '/admin' : '/'}
            aria-label="میرای"
            className={f.logo}
          >
            <Brand />
          </Link>
        )}
        {salon && !salon.staff && (
          <>
            <WalletLink />
            <Link href="/dashboard/subscription" className={f.plan}>
              <Crown size={18} />
              {membership(salon)}
            </Link>
            <Link
              href="/dashboard/sms"
              className={f.credit}
              aria-label={
                count === null
                  ? 'در حال دریافت موجودی پیامک'
                  : 'موجودی پیامک، ' + count + ' پیامک، مدیریت شارژ'
              }
            >
              <MessageSquareText size={18} />
              <span>{count ?? <Skeleton width={24} height={12} />} پیامک</span>
              {!salon.suspended && <Plus size={16} />}
            </Link>
          </>
        )}
        <AccountMenu
          user={user}
          role={salon?.staff ? staffRoleLabels[salon.staff.role] : 'مالک سالن'}
          salon={salon?.name}
          roles={alternateRoles}
          account={account.href}
          links={salon && !salon.staff ? [wallet, settings, branches, domain] : []}
        />
      </div>
    </header>
  )
}

function MoreMenu({ close }: { close: () => void }) {
  const path = usePathname()
  const { salon, tenantId } = useDashboard()
  return (
    <Modal titleId="more-menu-title" busy={false} className={f.moreMenu + ' sidebar-scroll'} onClose={close}>
      <div className={f.moreHeading}>
        <h2 id="more-menu-title">بخش‌های سالن</h2>
        <button type="button" className={s.close} aria-label="بستن" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {salon && !salon.staff && (
        <SidebarMenu label="سایر بخش‌های سالن" groups={moreGroups} current={path} close={close} />
      )}
      <LogoutButton className={f.logout} redirectTo={tenantId ? '/login' : '/'}>
        <LogOut size={18} /> خروج از حساب
      </LogoutButton>
      <div className={f.mobileFooter}>
        {salon && <SalonIdentity salon={salon} />}
        <AppVersion className={f.version} />
      </div>
    </Modal>
  )
}

export function RegistrationFrame({ children }: { children: ReactNode }) {
  return (
    <div className={s.shell + ' ' + f.frame} data-standalone="true">
      <header className={f.toolbar}>
        <div className={f.toolbarInner}>
          <Link href="/" aria-label="میرای" className={f.logo}>
            <Brand />
          </Link>
          <LogoutButton className={s.textAction} redirectTo="/register" changePhone>
            تغییر شماره موبایل
          </LogoutButton>
        </div>
      </header>
      <main className={f.main}>{children}</main>
    </div>
  )
}

export function AppFrame({ children }: { children: ReactNode }) {
  const { salon, workspaceOrigin } = useDashboard()
  const path = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  useEffect(() => setMoreOpen(false), [path])
  return (
    <div className={s.shell + ' ' + f.frame} data-standalone={!salon}>
      {salon && <Navigation more={() => setMoreOpen(true)} />}
      <Toolbar />
      <main className={f.main}>
        {salon?.suspended && path !== '/dashboard/new' && (
          <div className={s.suspended}>
            <Notice kind="error">
              دسترسی این سالن موقتاً محدود است.{' '}
              <Link href={platformSiteLink('/contact', workspaceOrigin)}>تماس با تیم میرای</Link>
            </Notice>
          </div>
        )}
        {children}
      </main>
      {moreOpen && <MoreMenu close={() => setMoreOpen(false)} />}
    </div>
  )
}
