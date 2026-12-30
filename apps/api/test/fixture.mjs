import { strict as assert } from 'node:assert'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

export const adminPhone = '09120000000'
export const ownerPhone = '09120000001'
export const testPassword = 'Miray-fixture-2026'
export const salonContact = {
  phone: '02112345678',
  province: 'تهران',
  city: 'تهران',
  address: 'خیابان ونک',
  password: testPassword,
}
export const invalidFullNames = [
  '',
  '   ',
  'سارا',
  'سارا‌نوری',
  'سارا -',
  'نسترن ‌',
  'سارا 👩',
  'سارا ۱۲',
  'نام! خانوادگی',
  'الف ' + 'ب'.repeat(97),
]

// Each salon within a disposable database has its own mobile account.
export function ownerFactory(base) {
  let sequence = 0
  return async () => {
    const owner = client(base, 'localhost', new Map(), { followLaunch: true })
    const phone = '09129' + String(++sequence).padStart(6, '0')
    assert.deepEqual(await owner.login(phone), { needsSalon: true, phone })
    return { owner, phone, ownerName: 'نگار رضایی' }
  }
}

export async function boot(t) {
  const block = createServer().listen(0, '127.0.0.1')
  await once(block, 'listening')
  const { port } = block.address()
  block.close()
  const base = 'http://127.0.0.1:' + port + '/api'
  const dir = await mkdtemp(join(tmpdir(), 'miray-api-'))
  const server = spawn(
    process.execPath,
    ['--import', 'tsx', '--import', './test/zarinpal.mjs', 'src/main.ts'],
    {
      cwd: new URL('../', import.meta.url),
      env: {
        ...process.env,
        TSX_TSCONFIG_PATH: 'tsconfig.json',
        NODE_ENV: 'test',
        API_PORT: String(port),
        DATABASE_URL: '',
        MIRAY_DATA_DIR: dir,
        MIRAY_ADMIN_PHONE: adminPhone,
        MIRAY_ADMIN_INITIAL_PASSWORD: testPassword,
        MIRAY_ADMIN_NAME: 'مدیر میرای',
      },
    },
  )
  let log = ''
  for (const stream of [server.stdout, server.stderr])
    stream.on('data', (chunk) => {
      log += chunk
    })
  t.after(async () => {
    if (server.exitCode === null) {
      const closed = once(server, 'exit')
      server.kill()
      await closed
    }
    await rm(dir, { recursive: true, force: true })
  })
  for (let i = 0; i < 200 && server.exitCode === null; i++) {
    await delay(100)
    const status = await fetch(base + '/me')
      .then((response) => response.status)
      .catch(() => 0)
    if (status === 401) return base
  }
  assert.fail('API failed to start\n' + log)
}

export function callback(checkout, status = 'OK') {
  assert.equal(checkout.status, 'redirect')
  const url = new URL(checkout.url)
  assert.equal(url.origin, 'https://sandbox.zarinpal.com')
  assert.match(url.pathname, /^\/pg\/StartPay\/S\d{35}$/)
  return { checkoutId: checkout.checkoutId, authority: url.pathname.split('/').at(-1), status }
}

export function client(base, host = 'localhost', cookies = new Map(), { followLaunch = false } = {}) {
  let currentHost = host
  async function raw(path, method = 'GET', data, overrideHost = currentHost) {
    const response = await fetch(base + path, {
      method,
      headers: {
        'x-miray-host': overrideHost,
        'content-type': 'application/json',
        cookie: Array.from(cookies)
          .map(([k, v]) => k + '=' + v)
          .join('; '),
      },
      body: JSON.stringify(data),
    })
    for (const header of response.headers.getSetCookie()) {
      const [k, v] = header.split(';')[0].split('=')
      cookies.set(k, v)
    }
    return response
  }
  async function request(path, method, data, overrideHost) {
    const response = await raw(path, method, data, overrideHost)
    return { status: response.status, result: await response.json() }
  }
  async function send(path, method = 'GET', data, expected, overrideHost) {
    const { status, result } = await request(path, method, data, overrideHost)
    assert.equal(
      status,
      expected ?? (method === 'POST' ? 201 : 200),
      method + ' ' + path + ' ' + JSON.stringify(result),
    )
    if (followLaunch && path === '/salons' && method === 'POST' && result.launch) {
      await send(
        '/auth/launch',
        'POST',
        { token: result.launch.token },
        201,
        new URL(result.launch.origin).host,
      )
      currentHost = new URL(result.launch.origin).host
    }
    return result
  }
  async function login(phone) {
    const intent = /^localhost(?::\d+)?$/.test(currentHost) && phone !== adminPhone ? 'setup' : 'workspace'
    const attempt = await request('/auth/login', 'POST', {
      phone,
      password: testPassword,
      intent,
    })
    if (attempt.status === 201) return attempt.result
    assert.equal(attempt.status, 401)
    await send('/auth/request', 'POST', { phone, intent })
    return send('/auth/verify', 'POST', { phone, code: '۱۲۳۴', intent })
  }
  const copy = () => client(base, currentHost, new Map(cookies))
  async function openSalon(salon) {
    const tenant = client(base, new URL(salon.launch.origin).host)
    await tenant.send('/auth/launch', 'POST', { token: salon.launch.token })
    return tenant
  }
  return { send, login, request, raw, copy, openSalon }
}
