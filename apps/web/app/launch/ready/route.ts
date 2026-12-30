import type { NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }
  const host = request.headers.get('host')
  if (!host) return Response.json({ ready: false }, { status: 400, headers })
  try {
    const response = await fetch('http://127.0.0.1:' + (process.env.API_PORT || '4000') + '/api/portal', {
      headers: { 'x-miray-host': host },
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    })
    const portal = response.ok && (await response.json()).salon
    if (portal) return Response.json({ salonId: portal.id }, { headers })
    return Response.json({ ready: false }, { status: response.ok ? 404 : response.status, headers })
  } catch {
    return Response.json({ ready: false }, { status: 503, headers })
  }
}
