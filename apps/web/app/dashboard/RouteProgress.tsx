'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useLayoutEffect, useRef } from 'react'
import s from './dashboard.module.css'

export function RouteProgress() {
  const ref = useRef<HTMLDivElement>(null)
  const route = usePathname() + '?' + useSearchParams().toString()

  useLayoutEffect(() => {
    const bar = ref.current!
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let pending: Animation | undefined
    let timeout: number

    function finish() {
      window.clearTimeout(timeout)
      if (!pending) return
      const transform = reduceMotion.matches ? 'none' : getComputedStyle(bar).transform
      pending.cancel()
      pending = undefined
      bar.animate(
        [
          { transform, opacity: 1 },
          { transform: 'scaleX(1)', opacity: 1, offset: 0.6 },
          { transform: 'scaleX(1)', opacity: 0 },
        ],
        { duration: reduceMotion.matches ? 180 : 380, easing: 'ease-out' },
      )
    }

    function start(event: Event) {
      const target = (event as CustomEvent<URL>).detail
      // During history traversal the address bar already contains the destination.
      if (target.pathname + '?' + target.searchParams.toString() === route) {
        finish()
        return
      }
      // Start immediately, outside React's pending route render. A second
      // navigation can continue the same bar while the first is still loading.
      if (!pending) {
        bar.getAnimations().forEach((animation) => animation.cancel())
        pending = bar.animate(
          reduceMotion.matches
            ? [{ opacity: 1 }, { opacity: 1 }]
            : [
                { transform: 'scaleX(0.06)', opacity: 1 },
                { transform: 'scaleX(0.94)', opacity: 1 },
              ],
          { duration: 8000, easing: 'cubic-bezier(0.02, 0.55, 0.16, 1)', fill: 'forwards' },
        )
      }
      window.clearTimeout(timeout)
      timeout = window.setTimeout(finish, 30000)
    }

    window.addEventListener('miray:dashboard-navigation', start)
    window.addEventListener('pagehide', finish)
    return () => {
      window.removeEventListener('miray:dashboard-navigation', start)
      window.removeEventListener('pagehide', finish)
      // The previous route's effect is cleaned up when the new URL commits.
      finish()
    }
  }, [route])

  return <div ref={ref} className={s.routeProgress} aria-hidden="true" />
}
