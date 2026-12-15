export * from '../../../packages/contracts'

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
  ) {
    super(message)
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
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
    toast(error.message)
    throw error
  }
  const result = await response.json().catch(() => null)
  signal?.throwIfAborted()
  if (!response.ok) {
    const error = new ApiError(
      response.status,
      typeof result?.message === 'string' && /[\u0600-\u06ff]/.test(result.message)
        ? result.message
        : 'درخواست انجام نشد. دوباره تلاش کنید.',
    )
    const checkingSession = method === 'GET' && (path === '/me' || path === '/admin')
    if (!(checkingSession && error.status === 401)) toast(error.message)
    throw error
  }
  return result as T
}

export function englishDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
}
export const formatNumber = (n: number) => n.toLocaleString('fa-IR')
