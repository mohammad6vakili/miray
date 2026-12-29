'use client'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ArrowUpLeft, ChevronDown, ChevronLeft, CircleUserRound, Menu, X } from 'lucide-react'
import { BackButton } from './BackLink'
import { Brand } from './Brand'
import { Modal } from './Modal'
import { PhotoThumb } from '@/components/PhotoThumb'
import { products, resources } from '@/lib/navigation'
import { SectionLink } from './Reveal'
import { useSiteRole } from './SiteSession'
import s from './Header.module.css'

const menus = {
  products: {
    title: 'امکانات',
    groups: products,
    feature: {
      image: '/photos/studio-menu.webp',
      label: 'پنل مدیریت میرای',
      title: 'سالن و شعبه‌ها در یک پنل',
      text: 'شعبه‌ها، تیم و اشتراک سالن را یک‌جا مدیریت کنید.',
      href: '/#workspace',
      action: 'آشنایی با پنل',
    },
  },
  resources: {
    title: 'منابع',
    groups: resources,
    feature: {
      image: '/photos/reception-menu.webp',
      label: 'گفت‌وگو با میرای',
      title: 'برای انتخاب به راهنمایی نیاز دارید؟',
      text: 'در زمان دلخواهتان دربارهٔ نیازهای سالن صحبت کنیم.',
      href: '/consultation',
      action: 'درخواست مشاوره',
    },
  },
}
type MenuKey = keyof typeof menus

const links = [
  { menu: 'products', photo: 'site' },
  { href: '/#roles', title: 'راهکارها', photo: 'staff' },
  { href: '/pricing', title: 'تعرفه‌ها', photo: 'plans' },
  { menu: 'resources', photo: 'guide' },
  { href: '/about', title: 'درباره ما', photo: 'manager' },
  { href: '/contact', title: 'تماس با ما', photo: 'assistant' },
] as const

function MenuGroups({ id }: { id: MenuKey }) {
  const { groups } = menus[id]
  const path = usePathname()
  return (
    <div className={s.columns} style={{ '--columns': groups.length } as React.CSSProperties}>
      {groups.map((group) => (
        <div className={s.group} key={group.title}>
          <strong>{group.title}</strong>
          {group.items.map(({ href, title, photo, note }) => (
            <SectionLink
              key={href}
              href={href}
              className={s.item}
              aria-current={path === href ? 'page' : undefined}
            >
              <PhotoThumb name={photo} className={s.thumb} />
              <span>
                {title}
                <small>{note}</small>
              </span>
            </SectionLink>
          ))}
        </div>
      ))}
      {id === 'products' && (
        <div className={s.overview}>
          <Link href="/features" aria-current={path === '/features' ? 'page' : undefined}>
            همهٔ امکانات میرای <ArrowLeft size={16} />
          </Link>
          <span>این ابزارها به‌تدریج به پنل اضافه می‌شوند.</span>
        </div>
      )}
    </div>
  )
}

function Panel({ id, expanded }: { id: MenuKey; expanded: boolean }) {
  const { feature } = menus[id]
  const role = useSiteRole()
  return (
    <div id={id} className={s.panel} data-scroll-area inert={!expanded}>
      <MenuGroups id={id} />
      <Link href={feature.href} className={s.feature}>
        <div>
          <img src={feature.image} width={560} height={373} loading="lazy" alt="" />
        </div>
        <small>{feature.label}</small>
        <b>{id === 'products' && role === 'admin' ? 'آشنایی با پنل سالن‌ها' : feature.title}</b>
        <p>{feature.text}</p>
        <span>
          {feature.action} <ArrowUpLeft size={16} />
        </span>
      </Link>
    </div>
  )
}

function AccountLinks() {
  const role = useSiteRole()
  if (role === 'pending') return null
  if (role === 'guest')
    return (
      <>
        <Link href="/login">ورود</Link>
        <Link href="/register" className="btn small">
          ثبت‌نام رایگان <ArrowLeft size={17} />
        </Link>
      </>
    )
  return (
    <>
      {role === 'admin' && <Link href="/dashboard/account">حساب کاربری</Link>}
      <Link className="btn small" href={role === 'admin' ? '/admin' : '/dashboard'}>
        <CircleUserRound size={18} aria-hidden />
        {role === 'admin' ? 'مدیریت میرای' : 'پنل سالن'}
      </Link>
    </>
  )
}

function MobileMenu({ close }: { close: () => void }) {
  const path = usePathname()
  const [section, setSection] = useState<MenuKey | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const consultation = menus.resources.feature

  useLayoutEffect(() => {
    if (section) back.current?.focus()
    else trigger.current?.focus()
  }, [section])

  return (
    <Modal className={s.mobile} titleId="menu-title" busy={false} onClose={close}>
      <nav className={s.menu} aria-labelledby="menu-title">
        <div className={s.menuHead}>
          <button type="button" className={s.close} onClick={close} aria-label="بستن فهرست">
            <X size={22} />
          </button>
          <div className={s.menuTitle}>
            {section ? (
              <BackButton label="بازگشت به فهرست اصلی" ref={back} onClick={() => setSection(null)} />
            ) : (
              <Link href="/" aria-label="میرای، صفحهٔ اصلی" className={s.logo}>
                <Brand />
              </Link>
            )}
            <h2 id="menu-title" hidden={!section}>
              {section ? menus[section].title : 'فهرست اصلی'}
            </h2>
          </div>
        </div>
        <div className={s.menuScroll} data-scroll-area hidden={!!section}>
          <div className={s.menuHome}>
            <div className={s.menuList}>
              {[{ href: '/', title: 'صفحهٔ اصلی', photo: 'morning' }, ...links].map((item) =>
                'menu' in item ? (
                  <button
                    key={item.menu}
                    type="button"
                    onClick={(event) => {
                      trigger.current = event.currentTarget
                      setSection(item.menu)
                    }}
                  >
                    <PhotoThumb name={item.photo} className={s.thumb} />
                    {menus[item.menu].title}
                    <ChevronLeft size={19} />
                  </button>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={path === item.href ? 'page' : undefined}
                  >
                    <PhotoThumb name={item.photo} className={s.thumb} />
                    {item.title}
                  </Link>
                ),
              )}
            </div>
            <Link className={s.consult} href={consultation.href}>
              <img src={consultation.image} alt="" width={560} height={373} />
              <b>برای انتخاب پلن کمک می‌خواهید؟</b>
              <span>
                {consultation.action} <ArrowLeft size={17} />
              </span>
            </Link>
          </div>
        </div>
        {section && (
          <div className={s.menuScroll} data-scroll-area>
            <MenuGroups id={section} />
          </div>
        )}
        <div className={s.menuActions}>
          <AccountLinks />
        </div>
      </nav>
    </Modal>
  )
}

export function Header() {
  const path = usePathname()
  const [open, setOpen] = useState<MenuKey | null>(null)
  const [mobile, setMobile] = useState(false)
  const root = useRef<HTMLElement>(null)
  const toggles = useRef<Partial<Record<MenuKey, HTMLButtonElement | null>>>({})
  const timer = useRef<number | undefined>(undefined)
  const hoverOnly = useRef(false)
  function clearTimer() {
    window.clearTimeout(timer.current)
  }
  function closePanel() {
    clearTimer()
    hoverOnly.current = false
    setOpen(null)
  }
  function close() {
    closePanel()
    setMobile(false)
  }
  useEffect(close, [path])
  useEffect(() => {
    const header = root.current!
    function scroll() {
      header.toggleAttribute('data-float', window.scrollY > 56)
    }
    const screen = matchMedia('(max-width: 980px)')
    scroll()
    window.addEventListener('scroll', scroll, { passive: true })
    screen.addEventListener('change', close)
    return () => {
      clearTimer()
      window.removeEventListener('scroll', scroll)
      screen.removeEventListener('change', close)
    }
  }, [])
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) close()
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (open) toggles.current[open]?.focus()
      closePanel()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  function dropdown(id: MenuKey) {
    const expanded = open === id
    function enter(e: PointerEvent) {
      if (e.pointerType !== 'mouse') return
      clearTimer()
      if (!expanded)
        timer.current = window.setTimeout(
          () => {
            hoverOnly.current = true
            setOpen(id)
          },
          open ? 65 : 130,
        )
    }
    return (
      <div
        key={id}
        className={s.dropdown}
        onPointerEnter={enter}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'mouse') return
          clearTimer()
          if (open) timer.current = window.setTimeout(closePanel, 200)
        }}
        onBlur={(e) => {
          if (expanded && !e.currentTarget.contains(e.relatedTarget)) closePanel()
        }}
      >
        <button
          ref={(el) => {
            toggles.current[id] = el
          }}
          onClick={(e) => {
            clearTimer()
            if (expanded && !(hoverOnly.current && e.detail > 0)) closePanel()
            else {
              hoverOnly.current = false
              setOpen(id)
            }
          }}
          aria-expanded={expanded}
          aria-controls={id}
        >
          {menus[id].title} <ChevronDown size={15} />
        </button>
        <Panel id={id} expanded={expanded} />
      </div>
    )
  }
  return (
    <header
      ref={root}
      className={s.header}
      onClick={(e) => {
        if ((e.target as Element).closest('a')) close()
      }}
    >
      <div className={s.bar}>
        <button
          type="button"
          className={s.toggle}
          aria-expanded={mobile}
          aria-haspopup="dialog"
          aria-label="نمایش فهرست"
          onClick={(event) => {
            closePanel()
            event.currentTarget.focus({ preventScroll: true })
            setMobile(true)
          }}
        >
          <Menu size={22} />
        </button>
        <Link href="/" aria-label="میرای، صفحهٔ اصلی" className={s.logo}>
          <Brand />
        </Link>
        <nav id="primary-nav" aria-label="فهرست اصلی" className={s.nav}>
          {links.map((item) =>
            'menu' in item ? (
              dropdown(item.menu)
            ) : (
              <Link key={item.href} href={item.href} aria-current={path === item.href ? 'page' : undefined}>
                {item.title}
              </Link>
            ),
          )}
        </nav>
        <div className={s.actions}>
          <AccountLinks />
        </div>
      </div>
      {mobile && <MobileMenu close={close} />}
    </header>
  )
}
