'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useId, useState, type CSSProperties, type MouseEvent } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  CircleUserRound,
  LogOut,
  Repeat2,
  ShieldCheck,
  UserRound,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { LogoutButton } from '@/components/LogoutButton'
import { Modal } from '@/components/Modal'
import { persianDigits, type SalonEntryRole, type User } from '@/lib/api'
import { Avatar } from './Avatar'
import s from './AccountMenu.module.css'

type Shortcut = { href: string; title: string; Icon: LucideIcon }
const switchRoles = {
  owner: { label: 'مدیر سالن', Icon: ShieldCheck },
  staff: { label: 'عضو تیم', Icon: UsersRound },
  provider: { label: 'خدمت‌دهنده', Icon: CalendarDays },
  customer: { label: 'مشتری', Icon: UserRound },
}

export function AccountMenu({
  user,
  role,
  salon,
  roles = [],
  account,
  links = [],
}: {
  user: User
  role: string
  salon?: string
  roles?: SalonEntryRole[]
  account: string
  links?: Shortcut[]
}) {
  const [position, setPosition] = useState<{ left: number; top: number; path: string }>()
  const path = usePathname()
  const titleId = useId()
  const open = position?.path === path
  const close = () => setPosition(undefined)

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const anchor = event.currentTarget.getBoundingClientRect()
    setPosition({
      left: anchor.left,
      top: anchor.bottom + 8,
      path,
    })
  }

  return (
    <>
      <button
        type="button"
        className={s.trigger}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={'منوی کاربر، ' + user.name}
      >
        <Avatar user={user} size={38} />
        <span className={s.triggerText}>
          <strong>
            <bdi>{user.name}</bdi>
          </strong>
          <small>{role}</small>
        </span>
        <ChevronDown size={15} aria-hidden />
      </button>
      {open && (
        <Modal
          titleId={titleId}
          className={s.popup + ' sidebar-scroll'}
          style={
            {
              '--menu-left': position.left + 'px',
              '--menu-top': position.top + 'px',
            } as CSSProperties
          }
          onClose={close}
          busy={false}
        >
          <div className={s.card}>
            <div className={s.identity}>
              <Avatar user={user} size={56} />
              <div>
                <h2 id={titleId}>
                  <bdi>{user.name}</bdi>
                </h2>
                <span className={s.phone}>
                  <bdi dir="ltr">{persianDigits(user.phone)}</bdi>
                </span>
              </div>
              <button type="button" className={s.close} aria-label="بستن منوی کاربر" onClick={close}>
                <X size={17} />
              </button>
            </div>
            <div className={s.context}>
              <span>
                <ShieldCheck size={14} aria-hidden />
                {role}
              </span>
              {salon && <bdi title={salon}>{salon}</bdi>}
            </div>
            {!!roles.length && (
              <div className={s.switches} aria-label="ورود با نقش دیگر" role="group">
                {roles.map((key) => {
                  const { label, Icon } = switchRoles[key]
                  return (
                    <Link key={key} href={'/login?reauth=1&switch=' + key} prefetch={false} onClick={close}>
                      {key === 'customer' ? (
                        <Repeat2 size={17} aria-hidden />
                      ) : (
                        <Icon size={17} aria-hidden />
                      )}
                      ورود به‌عنوان {label}
                      <ArrowLeft size={16} aria-hidden />
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
          <nav className={s.links} aria-label="میانبرهای حساب">
            {[{ href: account, title: 'حساب کاربری', Icon: CircleUserRound }, ...links].map(
              ({ href, title, Icon }) => (
                <Link key={href} href={href} onClick={close}>
                  <Icon size={18} aria-hidden />
                  {title}
                  <ChevronLeft size={16} aria-hidden />
                </Link>
              ),
            )}
          </nav>
          <LogoutButton
            className={s.logout}
            redirectTo="/login"
            customer={role === switchRoles.customer.label}
          >
            <LogOut size={18} aria-hidden /> خروج از حساب
          </LogoutButton>
        </Modal>
      )}
    </>
  )
}
