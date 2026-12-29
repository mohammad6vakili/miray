'use client'

import { useLayoutEffect } from 'react'
import { OverlayScrollbars, type PartialOptions } from 'overlayscrollbars'

const selector = '[data-scroll-area], dialog[open]'
const appearance: PartialOptions = {
  scrollbars: { theme: 'os-theme-miray', autoHide: 'leave', autoHideDelay: 500 },
}

function isScrollable(value: string) {
  return value === 'auto' || value === 'scroll'
}

export function PlatformScrollbars() {
  useLayoutEffect(() => {
    const body = document.body
    const page = OverlayScrollbars({ target: body, elements: { viewport: body } }, appearance)
    const areas = new Map<HTMLElement, OverlayScrollbars>()

    function connect(area: HTMLElement) {
      if (areas.has(area) || !area.matches(selector) || !area.isConnected) return
      const textarea = area.dataset.scrollArea === 'textarea' ? area.querySelector('textarea') : null
      const viewport = textarea ?? area
      const { overflowX, overflowY, position } = getComputedStyle(viewport)
      if (!isScrollable(overflowX) && !isScrollable(overflowY)) return

      // The scrollbar host has relative positioning by default. Keep fixed menus and dialogs in place.
      if (position !== 'static') viewport.style.setProperty('--miray-scroll-position', position)
      const instance = OverlayScrollbars(
        {
          target: viewport,
          elements: { viewport },
          scrollbars: textarea ? { slot: area } : undefined,
        },
        {
          ...appearance,
          overflow: {
            x: isScrollable(overflowX) ? 'scroll' : 'hidden',
            y: isScrollable(overflowY) ? 'scroll' : 'hidden',
          },
        },
        { destroyed: () => viewport.style.removeProperty('--miray-scroll-position') },
      )
      areas.set(area, instance)
    }

    function connectWithin(node: Node) {
      if (!(node instanceof HTMLElement)) return
      if (node.matches(selector)) connect(node)
      node.querySelectorAll<HTMLElement>(selector).forEach(connect)
    }

    connectWithin(body)
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes') connectWithin(record.target)
        else record.addedNodes.forEach(connectWithin)
      }
      for (const [area, instance] of areas) {
        if (area.isConnected && area.matches(selector)) continue
        instance.destroy()
        areas.delete(area)
      }
    })
    observer.observe(body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open', 'hidden', 'inert'],
    })

    function updateTextArea(event: Event) {
      if (event.target instanceof HTMLTextAreaElement && event.target.parentElement) {
        areas.get(event.target.parentElement)?.update()
      }
    }
    body.addEventListener('input', updateTextArea)
    return () => {
      observer.disconnect()
      body.removeEventListener('input', updateTextArea)
      for (const instance of areas.values()) instance.destroy()
      page.destroy()
    }
  }, [])

  return null
}
