export * from '../../../packages/contracts'

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body == null ? {} : { 'Content-Type': 'application/json' },
      body: body == null ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ApiError(0, 'ارتباط برقرار نشد. اینترنت را بررسی کنید و دوباره تلاش کنید.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof result?.message === 'string' ? result.message : 'درخواست انجام نشد. دوباره تلاش کنید.',
    )
  }
  return result as T
}

export function englishDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
}
export const formatNumber = (n: number) => n.toLocaleString('fa-IR')
