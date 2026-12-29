'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { formatNumber } from '@/lib/numbers'
import s from './SidebarMenu.module.css'

type Item = { href: string; title: string; Icon: LucideIcon; pending?: number }
export type MenuGroup = { id: string; title: string; links: readonly Item[] }
type Props = {
  label: string
  home?: Item
  groups: readonly MenuGroup[]
  current: string
  className?: string
  storageScope?: string
  close?: () => void
}

function Count({ value = 0 }: { value?: number }) {
  if (!value) return null
  return (
    <span className={s.count} aria-label={formatNumber(value) + ' مورد نیازمند بررسی'}>
      {formatNumber(value)}
    </span>
  )
}

function MenuLink({
  item: { href, title, Icon, pending },
  current,
  close,
}: { item: Item } & Pick<Props, 'current' | 'close'>) {
  return (
    <Link className={s.link} href={href} onClick={close} aria-current={current === href ? 'page' : undefined}>
      <Icon size={18} strokeWidth={1.8} aria-hidden />
      {title}
      <Count value={pending} />
    </Link>
  )
}

function Section({
  group,
  current,
  storageScope,
  close,
}: { group: MenuGroup } & Pick<Props, 'current' | 'storageScope' | 'close'>) {
  const panelId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const preference = storageScope && 'miray:sidebar:' + storageScope + ':' + group.id
  const active = group.links.some((item) => item.href === current)
  const [expanded, setExpanded] = useState(true)

  // Visiting a section reveals it without changing the saved choice.
  useLayoutEffect(() => {
    if (active) setExpanded(true)
    else if (preference) {
      try {
        setExpanded(localStorage.getItem(preference) !== 'collapsed')
      } catch {
        /* Storage is optional. */
      }
    }
  }, [active, current, preference])

  function toggle() {
    setExpanded(!expanded)
    if (!preference) return
    try {
      if (expanded) localStorage.setItem(preference, 'collapsed')
      else localStorage.removeItem(preference)
    } catch {
      /* Keep the in-memory choice when storage is disabled. */
    }
  }

  function reveal() {
    if (!active || !expanded || !storageScope) return
    const item = panel.current?.querySelector<HTMLElement>('[aria-current]')
    const list = item?.closest<HTMLElement>('[data-menu-list]')
    if (!item || !list || !list.clientHeight) return
    // Scroll only the menu on short screens, leaving the page where it is.
    const box = list.getBoundingClientRect()
    const link = item.getBoundingClientRect()
    if (link.bottom > box.bottom) list.scrollTop += link.bottom - box.bottom + 4
    else if (link.top < box.top) list.scrollTop -= box.top - link.top + 4
  }
  useEffect(reveal, [active, current, expanded, storageScope])

  return (
    <div className={s.group}>
      <button
        type="button"
        aria-controls={panelId}
        aria-expanded={expanded}
        className={s.trigger}
        data-active={active}
        onClick={toggle}
      >
        {group.title}
        {!expanded && <Count value={group.links.reduce((n, item) => n + (item.pending ?? 0), 0)} />}
        <ChevronDown size={15} aria-hidden />
      </button>
      <div
        id={panelId}
        ref={panel}
        className={s.panel}
        inert={!expanded}
        onTransitionEnd={(event) => {
          if (event.propertyName === 'grid-template-rows') reveal()
        }}
      >
        <div>
          {group.links.map((item) => (
            <MenuLink key={item.href} item={item} current={current} close={close} />
          ))}
        </div>
      </div>
    </div>
  )
}

export function SidebarMenu({ label, home, groups, current, close, storageScope, className = '' }: Props) {
  return (
    <nav aria-label={label} className={s.menu + ' ' + className}>
      {home && <MenuLink item={home} current={current} close={close} />}
      <div data-menu-list="" className={storageScope ? s.scroll : undefined}>
        {groups.map((group) =>
          group.links.length ? (
            <Section
              key={group.id}
              group={group}
              current={current}
              close={close}
              storageScope={storageScope}
            />
          ) : null,
        )}
      </div>
    </nav>
  )
}
