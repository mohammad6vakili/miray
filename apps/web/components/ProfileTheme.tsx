'use client'

import { useLayoutEffect } from 'react'
import type { Theme } from '@/lib/api'

export function applyTheme(theme: Theme, animate = false) {
  const root = document.documentElement
  if ((root.dataset.theme ?? 'light') === theme) return
  const update = () => {
    root.dataset.theme = theme
  }
  if (animate && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return document.startViewTransition(update).updateCallbackDone
  } else {
    update()
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.animate([{ opacity: 0.94 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
    }
  }
}

export function ProfileTheme({ theme }: { theme?: Theme }) {
  useLayoutEffect(() => {
    applyTheme(theme ?? 'light')
  }, [theme])
  useLayoutEffect(
    () => () => {
      delete document.documentElement.dataset.theme
    },
    [],
  )
  return null
}
