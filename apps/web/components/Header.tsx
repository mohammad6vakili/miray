'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import {
  ChevronDown,
  Menu,
  X,
  ArrowLeft,
  BookOpen,
  NotebookText,
  CircleUserRound,
  MessageCircle,
  CalendarDays,
  Compass,
  type LucideIcon,
} from 'lucide-react'
import { Brand } from './Brand'
import { features } from '@/lib/content'
import { api, type Session } from '@/lib/api'

const resources: [string, string, LucideIcon][] = [
  ['/docs', 'راهنمای استفاده', BookOpen],
  ['/blog', 'مجلهٔ میرای', NotebookText],
  ['/contact', 'تماس با ما', MessageCircle],
  ['/demo', 'هماهنگی جلسهٔ دمو', CalendarDays],
]

export function Header({ signedIn }: { signedIn: boolean }) {
  const path = usePathname()
  const [open, setOpen] = useState('')
  const [mobile, setMobile] = useState(false)
  const [me, setMe] = useState<Session>()
  const root = useRef<HTMLElement>(null)
  const menuToggle = useRef<HTMLButtonElement>(null)
  const toggles = useRef<Record<string, HTMLButtonElement | null>>({})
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
  function close() {
    setOpen('')
    setMobile(false)
  }
  useEffect(close, [path])
  useEffect(() => {
    function click(e: Event) {
      if (!root.current?.contains(e.target as Node)) close()
    }
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (open) {
        toggles.current[open]?.focus()
        setOpen('')
      } else if (mobile) {
        menuToggle.current?.focus()
        setMobile(false)
      }
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('focusin', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('focusin', click)
      document.removeEventListener('keydown', key)
    }
  }, [open, mobile])
  function toggle(id: string, title: string) {
    return (
      <button
        ref={(el) => {
          toggles.current[id] = el
        }}
        onClick={() => setOpen(open === id ? '' : id)}
        aria-expanded={open === id}
        aria-controls={open === id ? id : undefined}
      >
        {title}
        <ChevronDown size={15} />
      </button>
    )
  }
  return (
    <header
      ref={root}
      className="topbar"
      onClick={(e) => {
        if ((e.target as Element).closest('a')) close()
      }}
    >
      <div className="wide bar">
        <button
          className="navToggle"
          aria-expanded={mobile}
          aria-label={mobile ? 'بستن فهرست' : 'نمایش فهرست'}
          ref={menuToggle}
          onClick={() => {
            setOpen('')
            setMobile(!mobile)
          }}
        >
          {mobile ? <X /> : <Menu />}
        </button>
        <Link href="/" aria-label="میرای، صفحهٔ اصلی" className="barLogo">
          <Brand />
        </Link>
        <nav aria-label="فهرست اصلی" className={mobile ? 'nav active' : 'nav'}>
          <div className="dropdown">
            {toggle('products', 'امکانات')}
            {open === 'products' && (
              <div id="products" className="dropdownBox mega">
                <div className="megaInside">
                  <Link href="/features" className="overviewLink">
                    <Compass size={23} />
                    <b>آشنایی با امکانات میرای</b>
                    <ArrowLeft size={17} />
                  </Link>
                  {features.map((f) => (
                    <Link className="menuItem" key={f.id} href={'/features/' + f.id}>
                      <f.icon size={19} />
                      {f.title}
                    </Link>
                  ))}
                </div>
                <Link href="/#workspace" className="megaAside">
                  <img src="/studio.webp" alt="" />
                  <span>
                    پنل مدیریت سالن را ببینید <ArrowLeft size={16} />
                  </span>
                </Link>
              </div>
            )}
          </div>
          <Link href="/pricing" aria-current={path === '/pricing' ? 'page' : undefined}>
            تعرفه‌ها
          </Link>
          <div className="dropdown">
            {toggle('resources', 'منابع')}
            {open === 'resources' && (
              <div className="dropdownBox" id="resources">
                {resources.map(([href, title, Icon]) => (
                  <Link href={href} key={href} className="menuItem">
                    <Icon size={18} />
                    {title}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Link href="/about" aria-current={path === '/about' ? 'page' : undefined}>
            درباره ما
          </Link>
          <Link href="/contact" aria-current={path === '/contact' ? 'page' : undefined}>
            تماس با ما
          </Link>
          {me?.user.isAdmin && (
            <Link className="mobileOnly" href="/admin">
              مدیریت میرای
            </Link>
          )}
        </nav>
        <div className="headerActions">
          {me ? (
            <>
              {me.user.isAdmin && (
                <Link href="/admin" className="desktopOnly">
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
