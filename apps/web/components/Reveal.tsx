'use client'

import { useEffect, useLayoutEffect } from 'react'
import { usePathname } from 'next/navigation'
import { enableSiteScroll } from './siteScroll'

export function Reveal() {
  const page = usePathname()
  useLayoutEffect(enableSiteScroll, [page])

  useEffect(() => {
    function revealDetails(hash: string) {
      if (!hash) return
      const target = document.getElementById(hash.slice(1))
      if (target instanceof HTMLDetailsElement) target.open = true
    }
    const onHashChange = () => revealDetails(window.location.hash)
    // Next.js can push an in-page link without dispatching a native hashchange.
    function onLink(event: MouseEvent) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
      const link = event.target instanceof Element ? event.target.closest('a') : null
      if (!link || link.origin !== location.origin || link.pathname !== page || !link.hash) return
      revealDetails(link.hash)
      if (link.href === location.href) document.getElementById(link.hash.slice(1))?.scrollIntoView()
    }
    onHashChange()
    document.addEventListener('click', onLink, true)
    window.addEventListener('hashchange', onHashChange)
    return () => {
      document.removeEventListener('click', onLink, true)
      window.removeEventListener('hashchange', onHashChange)
    }
  }, [page])
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          if (!item.isIntersecting) continue
          item.target.classList.add('inView')
          observer.unobserve(item.target)
        }
      },
      { rootMargin: '0px 0px 8px 0px' },
    )
    document
      .querySelectorAll('.site :is([data-reveal], [data-cards] > *, .heading, .rowHeading)')
      .forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [page])
  return null
}
