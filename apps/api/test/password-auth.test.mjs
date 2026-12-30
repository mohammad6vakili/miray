import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { adminPhone, boot, client, ownerPhone, salonContact, testPassword } from './fixture.mjs'

test('password login, purpose-bound OTP, password rotation and 24-hour sessions', async (t) => {
  const base = await boot(t)
  const owner = client(base, 'localhost', new Map(), { followLaunch: true })
  const resetter = client(base)
  const phone = ownerPhone
  const code = '1234'
  const credentials = { phone, password: testPassword }

  const admin = client(base)
  const adminStart = await admin.raw('/auth/start', 'POST', { phone: adminPhone })
  assert.equal(adminStart.status, 201)
  assert.deepEqual(await adminStart.json(), { step: 'password' })
  assert.deepEqual(adminStart.headers.getSetCookie(), [])
  await admin.send('/me', 'GET', undefined, 401)

  await owner.send('/auth/start', 'POST', { phone: '123' }, 400)
  await owner.send('/auth/login', 'POST', credentials, 401)
  const signup = await owner.raw('/auth/start', 'POST', { phone: '+۹۸ ۹۱۲ ۰۰۰ ۰۰۰۱', intent: 'setup' })
  assert.equal(signup.status, 201)
  assert.deepEqual(await signup.json(), { step: 'code' })
  assert.match(signup.headers.get('set-cookie'), /^miray_otp=/)
  await owner.send('/me', 'GET', undefined, 401)
  await owner.send('/auth/reset', 'POST', { ...credentials, code, intent: 'setup' }, 400)
  await owner.send('/auth/verify', 'POST', { phone, code, intent: 'setup' })
  const profile = { ...salonContact, name: 'سالن آفتاب', slug: 'aftab', ownerName: 'پرستو کیانی' }
  await owner.send('/salons', 'POST', { ...profile, password: '' }, 400)
  await owner.send('/salons', 'POST', { ...profile, password: 'weak' }, 400)
  await owner.send('/salons', 'POST', profile)

  const login = await owner.raw('/auth/login', 'POST', credentials)
  assert.equal(login.status, 201)
  assert.match(login.headers.get('set-cookie'), /Max-Age=86400(?:;|$)/)
  const loggedIn = await login.json()
  const tenant = client(base, 'aftab.localhost')
  const ownerStart = await tenant.raw('/auth/start', 'POST', { phone })
  assert.equal(ownerStart.status, 201)
  assert.deepEqual(await ownerStart.json(), { step: 'password' })
  assert.deepEqual(ownerStart.headers.getSetCookie(), [])
  await tenant.send('/auth/start', 'POST', { phone: '09123456789' }, 403)
  await tenant.send('/me', 'GET', undefined, 401)
  assert.equal((await tenant.login(phone)).user.id, loggedIn.user.id)

  await resetter.send('/auth/request', 'POST', { phone, purpose: 'signup', intent: 'setup' })
  await resetter.send('/auth/verify', 'POST', { phone, code, intent: 'setup' }, 409)
  await resetter.send('/me', 'GET', undefined, 401)
  await owner.send(
    '/me/password',
    'PATCH',
    { currentPassword: 'incorrect', password: 'Miray-owner-2027' },
    400,
  )
  const stale = owner.copy()
  const password = 'Miray-owner-2027'
  await owner.send('/me/password', 'PATCH', { currentPassword: testPassword, password })
  assert.equal((await owner.send('/me')).user.id, loggedIn.user.id)
  await stale.send('/me', 'GET', undefined, 401)
  await tenant.send('/me', 'GET', undefined, 401)
  await stale.send('/auth/login', 'POST', credentials, 401)

  const resetPassword = 'Miray-owner-restored-2027'
  await resetter.send('/auth/request', 'POST', { phone, purpose: 'reset', intent: 'setup' })
  await resetter.send('/auth/verify', 'POST', { phone, code, intent: 'setup' }, 400)
  await resetter.send(
    '/auth/reset',
    'POST',
    { phone, code: '5432', password: resetPassword, intent: 'setup' },
    400,
  )
  await resetter.send('/auth/reset', 'POST', { phone, code, password: resetPassword, intent: 'setup' })
  await resetter.send('/auth/reset', 'POST', { phone, code, password: resetPassword, intent: 'setup' }, 400)
  await owner.send('/me', 'GET', undefined, 401)
  await resetter.send('/me', 'GET', undefined, 401)
  await resetter.send('/auth/login', 'POST', { phone, password }, 401)
  assert.equal(
    (await resetter.send('/auth/login', 'POST', { phone, password: resetPassword, intent: 'setup' })).user.id,
    loggedIn.user.id,
  )
  assert.equal((await client(base).login(adminPhone)).user.isAdmin, true)
})
