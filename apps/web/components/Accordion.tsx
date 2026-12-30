'use client'

import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type ReactNode } from 'react'
import s from './Accordion.module.css'

export function AccordionPanel({
  expanded,
  inert = !expanded,
  className = '',
  children,
  ...props
}: ComponentPropsWithRef<'div'> & { expanded: boolean }) {
  return (
    <div {...props} className={`${s.panel} ${className}`} data-expanded={expanded} inert={inert}>
      <div className={s.content}>{children}</div>
    </div>
  )
}

type AccordionProps = Omit<ComponentPropsWithRef<'div'>, 'title'> & {
  title: ReactNode
  triggerClassName?: string
  defaultExpanded?: boolean
  revealOnOpen?: boolean
}

export function Accordion({
  title,
  children,
  triggerClassName = '',
  defaultExpanded = false,
  revealOnOpen = false,
  ...props
}: AccordionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)

  function reveal() {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }

  useEffect(() => {
    if (revealOnOpen && expanded && matchMedia('(prefers-reduced-motion: reduce)').matches) reveal()
  }, [expanded, revealOnOpen])

  return (
    <div {...props}>
      <button
        type="button"
        className={`${s.trigger} ${triggerClassName}`}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((open) => !open)}
      >
        {title}
      </button>
      <AccordionPanel
        id={id}
        ref={panel}
        expanded={expanded}
        onTransitionEnd={
          revealOnOpen
            ? (event) => {
                if (
                  expanded &&
                  event.target === event.currentTarget &&
                  event.propertyName === 'grid-template-rows'
                )
                  reveal()
              }
            : undefined
        }
      >
        {children}
      </AccordionPanel>
    </div>
  )
}
