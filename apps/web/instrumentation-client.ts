// App Router emits this for links, programmatic navigation and browser history.
export function onRouterTransitionStart(url: string) {
  const target = new URL(url, window.location.href)
  if (target.origin !== window.location.origin || !/^\/dashboard(?:\/|$)/.test(target.pathname)) return
  window.dispatchEvent(new CustomEvent('miray:dashboard-navigation', { detail: target }))
}
