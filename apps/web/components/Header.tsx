'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { ChevronDown, ArrowLeft, CircleUserRound, ArrowUpLeft } from 'lucide-react'
import { Brand } from './Brand'
import { PhotoThumb } from '@/components/PhotoThumb'
import { products, resources } from '@/lib/navigation'
import { api, type Session } from '@/lib/api'
import s from './Header.module.css'

const menus = {
  products: {
    title: 'امکانات',
    groups: products,
    feature: {
      image: '/photos/studio-menu.webp',
      label: 'پنل مدیریت میرای',
      title: 'اولین سالن‌تان را بسازید',
      text: 'اطلاعات سالن، اشتراک و دامنه را از یک جا مدیریت کنید.',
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

function Panel({ id, expanded }: { id: MenuKey; expanded: boolean }) {
  const { groups, feature } = menus[id]
  return (
    <div id={id} className={s.panel} inert={!expanded}>
      <div className={s.columns} style={{ '--columns': groups.length } as React.CSSProperties}>
        {groups.map((group) => (
          <div className={s.group} key={group.title}>
            <strong>{group.title}</strong>
            {group.items.map(({ href, title, photo, note }) => (
              <Link key={href} href={href} className={s.item}>
                <PhotoThumb name={photo} className={s.thumb} />
                <span>
                  {title}
                  <small>{note}</small>
                </span>
              </Link>
            ))}
          </div>
        ))}
        {id === 'products' && (
          <div className={s.overview}>
            <Link href="/features">
              همهٔ امکانات میرای <ArrowLeft size={16} />
            </Link>
            <span>این ابزارها به‌تدریج به پنل اضافه می‌شوند.</span>
          </div>
        )}
      </div>
      <Link href={feature.href} className={s.feature}>
        <div>
          <img src={feature.image} width={560} height={373} loading="lazy" alt="" />
        </div>
        <small>{feature.label}</small>
        <b>{feature.title}</b>
        <p>{feature.text}</p>
        <span>
          {feature.action} <ArrowUpLeft size={16} />
        </span>
      </Link>
    </div>
  )
}

export function Header({ signedIn }: { signedIn: boolean }) {
  const path = usePathname()
  const [open, setOpen] = useState<MenuKey | null>(null)
  const [mobile, setMobile] = useState(false)
  const [me, setMe] = useState<Session>()
  const root = useRef<HTMLElement>(null)
  const menuToggle = useRef<HTMLButtonElement>(null)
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
  useEffect(() => {
    let active = true
    if (signedIn)
      api<Session>('/me')
        .then((r) => {
          if (active) setMe(r)
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [signedIn])
  useEffect(close, [path])
  useEffect(() => {
    if (mobile && open) toggles.current[open]?.scrollIntoView({ block: 'nearest' })
  }, [open, mobile])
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
    if (!mobile && !open) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) close()
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (open) {
        toggles.current[open]?.focus()
        closePanel()
      } else if (mobile) {
        menuToggle.current?.focus()
        close()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open, mobile])

  function dropdown(id: MenuKey) {
    const expanded = open === id
    function enter(e: PointerEvent) {
      if (mobile || e.pointerType !== 'mouse') return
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
        className={s.dropdown}
        onPointerEnter={enter}
        onPointerLeave={(e) => {
          if (mobile || e.pointerType !== 'mouse') return
          clearTimer()
          if (open) timer.current = window.setTimeout(closePanel, 200)
        }}
        onBlur={(e) => {
          if (!mobile && expanded && !e.currentTarget.contains(e.relatedTarget)) closePanel()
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
  function link(href: string, title: string) {
    return (
      <Link href={href} aria-current={path === href ? 'page' : undefined}>
        {title}
      </Link>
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
          className={s.toggle}
          aria-expanded={mobile}
          aria-controls="primary-nav"
          aria-label={mobile ? 'بستن فهرست' : 'نمایش فهرست'}
          ref={menuToggle}
          onClick={() => {
            closePanel()
            setMobile(!mobile)
          }}
        >
          <span />
          <span />
          <span />
        </button>
        <Link href="/" aria-label="میرای، صفحهٔ اصلی" className={s.logo}>
          <Brand />
        </Link>
        <nav id="primary-nav" aria-label="فهرست اصلی" className={s.nav} data-open={mobile}>
          {dropdown('products')}
          {link('/#roles', 'راهکارها')}
          {link('/pricing', 'تعرفه‌ها')}
          {dropdown('resources')}
          {link('/about', 'درباره ما')}
          {link('/contact', 'تماس با ما')}
          <Link className={s.mobileOnly} href="/consultation">
            درخواست مشاوره <ArrowLeft size={16} />
          </Link>
          {me?.user.isAdmin && (
            <Link className={s.mobileOnly} href="/admin">
              مدیریت میرای
            </Link>
          )}
        </nav>
        <div className={s.actions}>
          {me ? (
            <>
              {me.user.isAdmin && (
                <Link href="/admin" className={s.desktopOnly}>
                  مدیریت میرای
                </Link>
              )}
              <Link className="btn small" href="/dashboard">
                <CircleUserRound size={18} />
                حساب کاربری
              </Link>
            </>
          ) : (
            <>
              <Link href="/login">ورود</Link>
              <Link href="/register" className="btn small">
                ثبت‌نام رایگان
                <ArrowLeft size={17} />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
