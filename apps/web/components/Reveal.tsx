'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

export function Reveal() {
  const page = usePathname()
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
      { rootMargin: '0px 0px -24px 0px' },
    )
    document.querySelectorAll('.site [data-reveal]').forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [page])
  return null
}
