if (process.env.NODE_ENV === 'development') {
  const measure = performance.measure.bind(performance)

  performance.measure = (...args: Parameters<Performance['measure']>) => {
    const [name, options] = args
    // React Flight can end an errored or aborted server component before the browser time origin.
    // Keep that diagnostic entry from interrupting hydration. See react/react#37561.
    if (
      options &&
      typeof options === 'object' &&
      typeof options.end === 'number' &&
      options.end < 0 &&
      options.detail?.devtools?.trackGroup === 'Server Components ⚛' &&
      options.detail?.react?.kind === 'component' &&
      ['errored', 'aborted'].includes(options.detail.react.outcome)
    ) {
      const start = typeof options.start === 'number' ? Math.max(0, options.start) : 0
      return measure(name, { ...options, start, end: start })
    }
    return measure(...args)
  }
}

// App Router emits this for links, programmatic navigation and browser history.
export function onRouterTransitionStart(url: string) {
  const target = new URL(url, window.location.href)
  if (target.origin !== window.location.origin || !/^\/dashboard(?:\/|$)/.test(target.pathname)) return
  window.dispatchEvent(new CustomEvent('miray:dashboard-navigation', { detail: target }))
}
