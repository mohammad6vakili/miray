export function enableSiteScroll() {
  const site = document.querySelector<HTMLElement>('.site#top')
  if (!site) return
  const root = document.documentElement
  const motion = matchMedia('(prefers-reduced-motion: no-preference)')

  // Next uses this flag to keep route changes instant while in-page links animate.
  root.dataset.scrollBehavior = 'smooth'

  let frame = 0
  let position = 0
  let destination = 0
  let lastFrame = 0

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  function advance(now: number) {
    // Yield immediately if another interaction has moved the viewport.
    if (Math.abs(window.scrollY - position) > 1) return stop()
    const elapsed = Math.max(0, now - lastFrame)
    lastFrame = now
    position += (destination - position) * (1 - Math.exp(-elapsed / 48))
    if (Math.abs(destination - position) < 0.5) position = destination
    window.scrollTo({ top: position, behavior: 'instant' })
    frame = position === destination ? 0 : requestAnimationFrame(advance)
  }

  function wheel(event: WheelEvent) {
    const { deltaMode, deltaY } = event
    // Leave fine trackpad motion, zoom and nested controls to the browser.
    if (
      !motion.matches ||
      !event.cancelable ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      event.deltaX ||
      !deltaY ||
      (deltaMode === WheelEvent.DOM_DELTA_PIXEL && (Math.abs(deltaY) < 50 || !Number.isInteger(deltaY))) ||
      (event.target instanceof Element &&
        event.target.closest('nav, textarea, input, select, [contenteditable], [data-scroll-area]'))
    )
      return stop()

    const unit =
      deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 16
        : deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? root.clientHeight
          : 1
    const y = window.scrollY
    // Accumulate successive wheel steps, but reverse without coasting in the old direction.
    const from = frame && (destination - y) * deltaY > 0 ? destination : y
    destination = Math.max(0, Math.min(root.scrollHeight - root.clientHeight, from + deltaY * unit))
    if (destination === y) return stop()

    event.preventDefault()
    if (!frame) {
      position = y
      lastFrame = performance.now()
      frame = requestAnimationFrame(advance)
    }
  }

  site.addEventListener('wheel', wheel, { passive: false })
  window.addEventListener('pointerdown', stop)
  window.addEventListener('keydown', stop)
  motion.addEventListener('change', stop)
  return () => {
    stop()
    delete root.dataset.scrollBehavior
    site.removeEventListener('wheel', wheel)
    window.removeEventListener('pointerdown', stop)
    window.removeEventListener('keydown', stop)
    motion.removeEventListener('change', stop)
  }
}
