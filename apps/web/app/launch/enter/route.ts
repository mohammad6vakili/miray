import type { NextRequest } from 'next/server'
import type { Session } from '@/lib/api'
import { isPlatformHost, platformSuffix } from '@/lib/portal'
import { dashboardSalon, launchQuery, launchRequest, planChoice, setupDestination } from '@/lib/salon-routes'

function redirectTo(path: string, cookies: string[] = []) {
  const headers = new Headers({ Location: path, 'Cache-Control': 'no-store' })
  for (const cookie of cookies) headers.append('Set-Cookie', cookie)
  return new Response(null, { status: 303, headers })
}

function apiRequest(host: string, path: string, init?: RequestInit) {
  return fetch('http://127.0.0.1:' + (process.env.API_PORT || '4000') + '/api' + path, {
    ...init,
    headers: { ...init?.headers, 'x-miray-host': host },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
}

function platformSource(host: string, origin: string | null) {
  if (!origin || !URL.canParse(origin) || isPlatformHost(host)) return null
  const source = new URL(origin)
  const suffix = platformSuffix(host)
  const expectedProtocol = suffix === 'localhost' ? 'http:' : 'https:'
  if (
    source.protocol !== expectedProtocol ||
    !isPlatformHost(source.host) ||
    platformSuffix(source.host) !== suffix ||
    source.port !== (host.match(/:(\d+)$/)?.[1] || '')
  )
    return null
  return source.hostname
}

export async function POST(request: NextRequest) {
  const host = request.headers.get('host')?.toLowerCase() ?? ''
  const source = host && platformSource(host, request.headers.get('origin'))
  if (!source || !request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) {
    return redirectTo('/launch')
  }

  const body = await request.text().catch(() => '')
  if (body.length > 1000) return redirectTo('/launch')
  const form = new URLSearchParams(body)
  const requestId = launchRequest(form)
  const token = form.get('token')
  if (!requestId || !token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return redirectTo('/launch')

  const query = launchQuery(requestId, planChoice(form))
  query.set('source', source)
  const recovery = '/launch?' + query
  try {
    const response = await apiRequest(host, '/auth/launch', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: request.headers.get('cookie') ?? '' },
      body: JSON.stringify({ token }),
    })
    const cookies = response.headers.getSetCookie()
    if (response.ok && cookies.length) return redirectTo('/launch/enter?' + query, cookies)
    if ([404, 408, 425, 429].includes(response.status) || response.status >= 500) {
      return redirectTo(recovery + '#' + token)
    }
    return redirectTo(recovery)
  } catch {
    return redirectTo(recovery + '#' + token)
  }
}

// Read back the host-only cookie before opening the dashboard. HTTP redirects render no intermediate page.
export async function GET(request: NextRequest) {
  const host = request.headers.get('host')?.toLowerCase() ?? ''
  if (!host || isPlatformHost(host)) return redirectTo('/launch')
  const query = request.nextUrl.searchParams
  try {
    const response = await apiRequest(host, '/me', {
      headers: { cookie: request.headers.get('cookie') ?? '' },
    })
    if (response.ok) {
      const session: Session = await response.json()
      const salon = dashboardSalon(session)
      if (salon && !salon.staff) return redirectTo(setupDestination(planChoice(query)))
    }
  } catch {
    // Keep recovery available while the tenant or the API is restarting.
  }
  return redirectTo('/launch' + request.nextUrl.search)
}
