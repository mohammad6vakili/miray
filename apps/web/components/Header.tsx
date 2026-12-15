'use client'
import { useEffect, useState, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ChevronDown,
  Menu,
  X,
  ArrowLeft,
  BookOpen,
  NotebookText,
  LayoutGrid,
  CircleUserRound,
} from 'lucide-react'
import { Brand } from './Brand'
import { features } from '@/lib/content'
import { api, type Session } from '@/lib/api'

const resources = [
  { title: 'راهنمای استفاده', href: '/docs', icon: BookOpen },
  { title: 'وبلاگ میرای', href: '/blog', icon: NotebookText },
]
export function Header({ signedIn }: { signedIn: boolean }) {
  const path = usePathname()
  const [open, setOpen] = useState('')
  const [mobile, setMobile] = useState(false)
  const [me, setMe] = useState<Session>()
  const root = useRef<HTMLElement>(null)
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
  useEffect(() => {
    setOpen('')
    setMobile(false)
  }, [path])
  useEffect(() => {
    function click(e: Event) {
      if (!root.current?.contains(e.target as Node)) {
        setOpen('')
        setMobile(false)
      }
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen('')
        setMobile(false)
      }
    }
    document.addEventListener('click', click)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('click', click)
      document.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <header ref={root} className="topbar">
      <div className="wide bar">
        <button
          aria-label={mobile ? 'بستن فهرست' : 'نمایش فهرست'}
          className="navToggle"
          aria-expanded={mobile}
          onClick={() => setMobile(!mobile)}
        >
          {mobile ? <X /> : <Menu />}
        </button>
        <Link href="/" aria-label="میرای، صفحهٔ اصلی">
          <Brand />
        </Link>
        <nav
          className={mobile ? 'nav active' : 'nav'}
          onClick={(e) => {
            if ((e.target as Element).closest('a')) {
              setOpen('')
              setMobile(false)
            }
          }}
        >
          <div className="dropdown">
            <button
              onClick={() => setOpen(open === 'product' ? '' : 'product')}
              aria-expanded={open === 'product'}
            >
              امکانات <ChevronDown size={16} />
            </button>
            {open === 'product' && (
              <div className="dropdownBox mega">
                {features.slice(0, 6).map((f) => (
                  <Link key={f.id} href={'/features/' + f.id}>
                    <f.icon size={20} color={f.color} />
                    {f.title}
                  </Link>
                ))}
                <Link href="/features">
                  <LayoutGrid size={18} />
                  همهٔ امکانات
                  <ArrowLeft size={16} />
                </Link>
              </div>
            )}
          </div>
          <Link href="/pricing">تعرفه‌ها</Link>
          <div className="dropdown">
            <button
              onClick={() => setOpen(open === 'resources' ? '' : 'resources')}
              aria-expanded={open === 'resources'}
            >
              منابع <ChevronDown size={16} />
            </button>
            {open === 'resources' && (
              <div className="dropdownBox">
                {resources.map((r) => (
                  <Link href={r.href} key={r.href}>
                    <r.icon size={18} />
                    {r.title}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Link href="/about">درباره ما</Link>
          <Link href="/contact">تماس با ما</Link>
          <Link className="mobileOnly" href="/demo">
            درخواست دمو
          </Link>
        </nav>
        <div className="headerActions">
          {me ? (
            <>
              {me.user.isAdmin && <Link href="/admin">مدیریت</Link>}
              <Link href="/dashboard" className="btn small">
                <CircleUserRound size={18} />
                حساب کاربری
              </Link>
            </>
          ) : (
            <>
              <Link href="/login">ورود</Link>
              <Link className="btn small" href="/register">
                ثبت‌نام رایگان
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
