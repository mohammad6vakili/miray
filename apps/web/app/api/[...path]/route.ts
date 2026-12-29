import type { NextRequest } from 'next/server'
import { excelContentType, excelFilename } from '@/lib/excel'

async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const host = request.headers.get('host')?.toLowerCase()
  const origin = request.headers.get('origin')
  const { path } = await params
  if (
    !host ||
    (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) ||
    path.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part))
  ) {
    return Response.json({ message: 'درخواست معتبر نیست.' }, { status: 403 })
  }
  const headers = new Headers({
    'x-miray-host': host,
    cookie: request.headers.get('cookie') || '',
    'content-type': 'application/json',
  })
  const method = request.method
  const body = method === 'GET' ? undefined : await request.text()
  const upload = method === 'PATCH' && /^admin\/wallet\/withdrawals\/[0-9a-f-]{36}$/i.test(path.join('/'))
  if (
    body &&
    (!request.headers.get('content-type')?.startsWith('application/json') ||
      body.length > (upload ? 3 * 1024 * 1024 : 32768))
  ) {
    return Response.json({ message: 'محتوای درخواست معتبر نیست.' }, { status: 400 })
  }
  try {
    const upstream = await fetch(
      'http://127.0.0.1:' + (process.env.API_PORT || '4000') + '/api/' + path.join('/'),
      {
        method,
        body: body || undefined,
        headers,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(18000),
      },
    )
    const workbook = method === 'GET' && upstream.ok && excelFilename(upstream.headers)
    const respHeaders = new Headers({
      'Content-Type': workbook ? excelContentType : 'application/json',
      'Cache-Control': 'private, no-store',
    })
    if (workbook) respHeaders.set('Content-Disposition', `attachment; filename="${workbook}"`)
    for (const cookie of upstream.headers.getSetCookie()) respHeaders.append('set-cookie', cookie)
    return new Response(upstream.body, { status: upstream.status, headers: respHeaders })
  } catch {
    return Response.json(
      { message: 'ارتباط با میرای برقرار نشد. کمی بعد دوباره تلاش کنید.' },
      { status: 503 },
    )
  }
}
export { forward as GET, forward as POST, forward as PATCH, forward as DELETE }
