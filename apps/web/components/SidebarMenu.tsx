'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { formatNumber } from '@/lib/numbers'
import { AccordionPanel } from './Accordion'
import s from './SidebarMenu.module.css'

type Item = { href: string; title: string; Icon: LucideIcon; pending?: number }
export type MenuGroup = {
  id: string
  title: string
  links: readonly Item[]
  action?: (className: string) => ReactNode
}
type Props = {
  label: string
  home?: Item
  groups: readonly MenuGroup[]
  current: string
  className?: string
  scrollable?: boolean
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

function Section({ group, current, close }: { group: MenuGroup } & Pick<Props, 'current' | 'close'>) {
  const panelId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const active = group.links.some((item) => item.href === current)
  const [expanded, setExpanded] = useState(true)

  // A new visit starts fully expanded. Only reopen a collapsed group when navigating into it.
  useLayoutEffect(() => {
    if (active) setExpanded(true)
  }, [active, current])

  function reveal() {
    if (!active || !expanded) return
    const item = panel.current?.querySelector<HTMLElement>('[aria-current]')
    const list = item?.closest<HTMLElement>('[data-menu-list]')
    if (!item || !list || !list.clientHeight) return
    // Scroll only the menu on short screens, leaving the page where it is.
    const box = list.getBoundingClientRect()
    const link = item.getBoundingClientRect()
    if (link.bottom > box.bottom) list.scrollTop += link.bottom - box.bottom + 4
    else if (link.top < box.top) list.scrollTop -= box.top - link.top + 4
  }
  useEffect(reveal, [active, current, expanded])

  return (
    <div className={s.group}>
      <button
        type="button"
        aria-controls={panelId}
        aria-expanded={expanded}
        className={s.trigger}
        data-active={active}
        onClick={() => setExpanded((open) => !open)}
      >
        {group.title}
        {!expanded && <Count value={group.links.reduce((n, item) => n + (item.pending ?? 0), 0)} />}
        <ChevronDown size={15} aria-hidden />
      </button>
      <AccordionPanel
        id={panelId}
        ref={panel}
        expanded={expanded}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === 'grid-template-rows') reveal()
        }}
      >
        {group.links.map((item) => (
          <MenuLink key={item.href} item={item} current={current} close={close} />
        ))}
        {group.action?.(s.link)}
      </AccordionPanel>
    </div>
  )
}

export function SidebarMenu({ label, home, groups, current, close, scrollable, className = '' }: Props) {
  return (
    <nav aria-label={label} className={s.menu + ' ' + className}>
      <div
        data-menu-list={scrollable ? '' : undefined}
        data-scroll-area={scrollable ? '' : undefined}
        className={scrollable ? 'sidebar-scroll' : undefined}
      >
        {home && <MenuLink item={home} current={current} close={close} />}
        {groups.map((group) =>
          group.links.length ? (
            <Section key={group.id} group={group} current={current} close={close} />
          ) : null,
        )}
      </div>
    </nav>
  )
}
