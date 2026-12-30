'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, CircleUserRound, House, LayoutGrid, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { AppVersion } from '@/components/AppVersion'
import { Brand } from '@/components/Brand'
import { AccountMenu } from './account/AccountMenu'
import { accountHref } from '@/lib/salon-routes'
import { useDashboard } from './shared'
import c from './PortalFrame.module.css'
import s from './dashboard.module.css'

export function PortalFrame({ children }: { children: ReactNode }) {
  const { customer, salon, user, view, providerMode, alternateRoles, entryRole } = useDashboard()
  const path = usePathname()
  const home = customer ? '/dashboard/customer' : '/dashboard/provider'
  const Home = customer ? House : CalendarDays
  const canManage = salon && (!salon.staff || salon.staff.role !== 'member')
  const links = [
    { href: home, label: customer ? 'خانه' : 'برنامهٔ من', Icon: Home },
    { href: accountHref(view), label: 'حساب کاربری', Icon: CircleUserRound },
    ...(customer ? [{ href: accountHref('customer', true), label: 'کیف پول شخصی', Icon: Wallet }] : []),
    ...(canManage && !providerMode ? [{ href: '/dashboard', label: 'پنل سالن', Icon: LayoutGrid }] : []),
  ]
  return (
    <div className={s.shell + ' ' + c.frame}>
      <header className={c.header}>
        <div className={c.bar}>
          <div className={c.identity}>
            <Link href="/" aria-label="صفحهٔ سالن">
              <Brand />
            </Link>
            <span>
              <strong>{customer?.name ?? salon?.name}</strong>
              <small>{customer ? 'حساب مشتری' : 'پنل خدمت‌دهنده'}</small>
            </span>
          </div>
          <AccountMenu
            user={user}
            role={
              customer
                ? 'مشتری'
                : entryRole === 'owner'
                  ? 'مالک سالن'
                  : entryRole === 'staff'
                    ? 'عضو تیم'
                    : 'خدمت‌دهنده'
            }
            salon={customer?.name ?? salon?.name}
            roles={alternateRoles}
            account={accountHref(view)}
            links={links
              .filter(({ href }) => href !== accountHref(view))
              .map(({ label, ...link }) => ({ ...link, title: label }))}
          />
        </div>
      </header>
      <nav className={c.nav} aria-label="منوی حساب">
        {links.map(({ href, label, Icon }) => (
          <Link href={href} key={href} aria-current={path === href.split('?')[0] ? 'page' : undefined}>
            <Icon size={17} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
      <main className={c.main}>{children}</main>
      <AppVersion className={c.version} />
    </div>
  )
}
