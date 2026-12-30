import { excelFilename } from './excel'

export * from '../../../packages/contracts'
export { englishDigits, formatNumber, persianDigits } from './numbers'

// Never put session credentials in storage. Only signal that other tabs need a fresh session.
const sessionEvent = 'miray:session-changed'
export function onSessionChange(refresh: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === sessionEvent) refresh()
  }
  const restore = (event: PageTransitionEvent) => {
    if (event.persisted) refresh()
  }
  window.addEventListener('storage', storage)
  window.addEventListener('pageshow', restore)
  return () => {
    window.removeEventListener('storage', storage)
    window.removeEventListener('pageshow', restore)
  }
}

export const toastEvent = 'miray:toast'
export function toast(message: string) {
  if (typeof window !== 'undefined' && message.trim()) {
    window.dispatchEvent(new CustomEvent(toastEvent, { detail: message }))
  }
}
export function dismissToast() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(toastEvent))
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message)
  }
}

async function request(path: string, method = 'GET', body?: unknown, signal?: AbortSignal, quiet = false) {
  let response: Response
  const timeout = AbortSignal.timeout(20000)
  try {
    response = await fetch('/api' + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body == null ? {} : { 'Content-Type': 'application/json' },
      body: body == null ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    signal?.throwIfAborted()
    const error = new ApiError(0, 'ارتباط برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.')
    if (!quiet) toast(error.message)
    throw error
  }
  signal?.throwIfAborted()
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    signal?.throwIfAborted()
    const error = new ApiError(
      response.status,
      typeof result?.message === 'string' && /[\u0600-\u06ff]/.test(result.message)
        ? result.message
        : 'درخواست انجام نشد. دوباره تلاش کنید.',
      typeof result?.code === 'string' ? result.code : undefined,
    )
    const checkingSession = method === 'GET' && ['/me', '/admin', '/auth/setup'].includes(path)
    if (!quiet && !(checkingSession && error.status === 401)) toast(error.message)
    throw error
  }
  return response
}

export async function api<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
  options?: { quiet?: boolean },
): Promise<T> {
  const quiet = options?.quiet ?? false
  const response = await request(path, method, body, signal, quiet)
  const result = await response.json().catch(() => null)
  signal?.throwIfAborted()
  if (result == null) {
    const error = new ApiError(0, 'پاسخ کامل دریافت نشد. دوباره تلاش کنید.')
    if (!quiet) toast(error.message)
    throw error
  }
  const setup = body && typeof body === 'object' && 'intent' in body && body.intent === 'setup'
  if (
    !setup &&
    ((method === 'POST' &&
      !result.roles &&
      result.step !== 'code' &&
      ['/auth/login', '/auth/role', '/auth/verify', '/auth/reset', '/auth/logout', '/auth/launch'].includes(
        path,
      )) ||
      (method === 'PATCH' && ['/me/password', '/me/theme'].includes(path)))
  ) {
    try {
      localStorage.setItem(sessionEvent, String(Date.now()))
    } catch {
      // The current tab still navigates normally when browser storage is unavailable.
    }
  }
  return result as T
}

export async function downloadExcel(path: string) {
  const response = await request(path)
  const filename = excelFilename(response.headers)
  const file = filename ? await response.blob().catch(() => null) : null
  if (!filename || !file?.size) {
    const error = new ApiError(0, 'دریافت فایل اکسل انجام نشد. دوباره تلاش کنید.')
    toast(error.message)
    throw error
  }

  const anchor = document.createElement('a')
  const url = URL.createObjectURL(file)
  try {
    anchor.href = url
    anchor.download = filename
    document.body.append(anchor)
    anchor.click()
  } finally {
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
