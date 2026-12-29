import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'
import sharp from 'sharp'
import {
  adminPhone,
  boot,
  client,
  invalidFullNames,
  ownerFactory,
  ownerPhone,
  salonContact,
} from './fixture.mjs'

process.env.TSX_TSCONFIG_PATH = fileURLToPath(new URL('../tsconfig.json', import.meta.url))
const { require: loadTS } = await import('tsx/cjs/api')
const { excelContentType, staffScheduleOn } = loadTS('../../../packages/contracts/index.ts', import.meta.url)

const shift = (start, end) => ({ start, end })
const week = (...saturday) => [saturday, [], [], [], [], [], []]
const leave = { start: '2025-03-21', end: '2025-03-22', title: 'مرخصی شخصی', shifts: [] }
const hours = week(shift('09:00', '13:00'), shift('14:00', '18:00'))
const entry = (phone, branchIds, props = {}) => ({
  name: 'سارا کریمی',
  phone,
  branchIds,
  kind: 'provider',
  password: salonContact.password,
  role: 'member',
  ...props,
})
const find = (roster, id) => roster.members.find((member) => member.id === id)

async function workbook(owner, staff) {
  const response = await owner.raw(staff + '/export')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), excelContentType)
  assert.match(
    response.headers.get('content-disposition'),
    /^attachment; filename="miray-staff-\d{4}-\d{2}-\d{2}\.xlsx"$/,
  )
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(Buffer.from(await response.arrayBuffer()))
  assert.deepEqual(
    book.worksheets.map((sheet) => sheet.name),
    ['کارکنان', 'برنامهٔ هفتگی', 'مرخصی و ساعت ویژه'],
  )
  for (const sheet of book.worksheets) {
    assert.equal(sheet.views[0].rightToLeft, true)
    assert.equal(sheet.views[0].topLeftCell, 'C5')
    assert.match(sheet.getCell('A3').value, /زمان گزارش.*[۰-۹]{4}\/[۰-۹]{2}\/[۰-۹]{2}/)
    assert.doesNotMatch(sheet.getCell('E3').value, /تومان/)
  }
  return book.worksheets
}

test('staff records, access grants and branch-scoped permissions', async (t) => {
  const base = await boot(t)
  const newOwner = ownerFactory(base)
  const admin = client(base)
  await admin.login(adminPhone)
  async function create(slug, plan, account) {
    const { owner, phone, ownerName } = account ?? (await newOwner())
    const salon = await owner.send('/salons', 'POST', {
      ...salonContact,
      name: 'سالن ' + slug,
      slug,
      ownerName,
    })
    const path = '/salons/' + salon.id
    const staff = path + '/staff'
    const branches = path + '/branches'
    const settings = () => owner.send(path + '/settings')
    const grant = async (plan) => {
      const {
        salon: { billingRevision },
      } = await settings()
      await admin.send('/admin' + path, 'PATCH', {
        plan,
        billingRevision,
        months: 1,
        requestId: randomUUID(),
      })
    }
    if (plan) await grant(plan)
    const main = (await settings()).branches[0].id
    const addBranch = async (name) =>
      (await owner.send(branches, 'POST', { name })).branches.find((b) => b.name === name).id
    const read = () => owner.send(staff)
    const add = async (phone, props) =>
      (await owner.send(staff, 'POST', entry(phone, [main], props))).members.find((m) => m.phone === phone)
    const edit = async (member, changes, status) => {
      const result = await owner.send(
        staff + '/' + member.id,
        'PATCH',
        { version: member.version, ...changes },
        status,
      )
      if (!status) return find(result, member.id)
    }
    const invite = async (phone, props) => edit(await add(phone, props), { invited: true })
    return { owner, phone, salon, path, staff, branches, grant, main, addBranch, read, add, edit, invite }
  }

  await t.test(
    'identity, avatar and branch updates are validated atomically and isolated by tenant',
    async () => {
      const a = await create('staff-one')
      const { owner } = a
      const b = await create('staff-two', 'base')
      const phone = '09121110000'
      const profile = entry(phone, [a.main])
      await owner.send(a.staff, 'POST', profile, 403)
      await a.grant('pro')
      const stranger = client(base)
      await stranger.login('09121110001')
      const tenant = client(base, 'staff-two.localhost')
      await tenant.login(b.phone)
      for (const [caller, status] of [
        [client(base), 401],
        [stranger, 401],
        [b.owner, 404],
        [admin, 403],
        [tenant, 404],
      ]) {
        await caller.send(a.staff, 'GET', undefined, status)
        await caller.send(a.staff, 'POST', profile, status)
        await caller.send(a.staff + '/export', 'GET', undefined, status)
      }
      for (const invalid of [
        { phone: adminPhone },
        { phone: a.phone },
        { phone: '123' },
        ...invalidFullNames.map((name) => ({ name })),
        { kind: 'owner' },
        { role: 'admin' },
        { invited: true },
        { branchIds: [] },
        { branchIds: [a.main, a.main] },
        { avatar: 'https://example.com/image.jpg' },
      ])
        await owner.send(a.staff, 'POST', { ...profile, ...invalid }, 400)
      await owner.send(a.staff, 'POST', entry(phone, [b.main]), 404)
      const extra = await a.addBranch('شمال')
      await owner.send(a.branches + '/' + extra, 'PATCH', { enabled: false })
      await owner.send(a.staff, 'POST', entry(phone, [extra]), 409)
      await owner.send(a.branches + '/' + extra, 'PATCH', { enabled: true })
      const file = await sharp({ create: { width: 192, height: 192, channels: 3, background: '#9c0041' } })
        .jpeg()
        .withMetadata()
        .toBuffer()
      const member = await a.add(phone, { avatar: 'data:image/jpeg;base64,' + file.toString('base64') })
      assert.match(member.avatar, /^data:image\/webp;base64,/)
      assert.equal(
        (await sharp(Buffer.from(member.avatar.split(',')[1], 'base64')).metadata()).exif,
        undefined,
      )
      assert.equal(member.invited, false)
      assert.equal(member.active, true)
      const sibling = await b.add(phone)
      await owner.send(a.staff, 'POST', { ...profile, phone: '+۹۸۹۱۲۱۱۱۰۰۰۰' }, 409)
      await a.edit(sibling, { name: 'نیلوفر نوری' }, 404)
      for (const name of invalidFullNames) await a.edit(member, { name }, 400)
      await a.edit(member, { branchIds: [extra, b.main] }, 404)
      await a.edit(member, { phone: a.phone }, 400)
      await a.edit(member, { phone: adminPhone }, 400)
      await owner.send(a.staff + '/' + member.id, 'PATCH', { name: 'نیلوفر نوری' }, 400)
      const changed = await a.edit(member, {
        name: 'سارا نوری',
        avatar: null,
        specialty: 'رنگ مو',
        branchIds: [extra],
      })
      await a.edit(member, { name: 'نیلوفر نوری' }, 409)
      assert.equal(changed.avatar, null)
      assert.deepEqual(changed.branchIds, [extra])
      assert.equal(changed.specialty, 'رنگ مو')
      await owner.send(a.branches + '/' + extra, 'DELETE', undefined, 409)
      assert.deepEqual((await a.read()).members, [changed])
      const corrected = await a.edit(changed, { phone: '+۹۸۹۱۲۱۱۱۰۰۰۳' })
      assert.equal(corrected.phone, '09121110003')
      assert.equal(corrected.id, changed.id)
      await a.edit(changed, { phone }, 409)
      const registered = async () =>
        (await admin.send('/admin')).users.find((user) => user.phone === corrected.phone)
      assert.equal(await registered(), undefined)
      assert.equal(corrected.needsInitialPassword, true)
      await a.edit(corrected, { invited: true }, 400)
      const withPassword = await a.edit(corrected, { password: salonContact.password })
      const invited = await a.edit(withPassword, { invited: true })
      assert.equal((await registered()).name, changed.name)
      await a.edit(invited, { phone }, 409)
      const revoked = await a.edit(invited, { invited: false })
      await a.add('09121110002')
      await a.edit(revoked, { phone: '09121110002' }, 409)
      const restored = await a.edit(revoked, { phone })
      assert.equal(restored.phone, phone)
      assert.equal(restored.invited, false)
      assert.deepEqual((await b.read()).members, [sibling])
    },
  )

  await t.test(
    'invitation allows personal access only, is independent of SMS and is revocable in existing sessions',
    async () => {
      const a = await create('staff-login', 'pro')
      const { owner } = a
      const phone = '09121110004'
      const tenant = client(base, 'staff-login.localhost')
      const before = await owner.send(a.path + '/sms/balance')
      const first = await a.add(phone)
      await a.add('09121110005')
      const staff = a.staff + '/' + first.id
      await tenant.send('/auth/login', 'POST', { phone, password: salonContact.password }, 401)
      // A previous invitation created an account whose access has since been revoked.
      const earlier = await create('staff-previous', 'base')
      const prior = await earlier.invite(phone, { name: 'هانیه صادقی' })
      await earlier.edit(prior, { invited: false })
      const oldSession = client(base)
      const existing = await oldSession.login(phone)
      assert.equal(existing.user.name, 'هانیه صادقی')
      assert.deepEqual(existing.salons, [])
      assert.notEqual(existing.user.name, first.name)
      const pending = await a.edit(first, { invited: true })
      assert.ok(pending.invited && !pending.joined)
      const session = await tenant.login(phone)
      assert.equal(session.user.id, existing.user.id)
      assert.equal(session.user.name, existing.user.name)
      assert.equal(session.salons.length, 1)
      assert.equal(session.salons[0].staff.id, first.id)
      assert.equal(session.salons[0].staff.role, 'member')
      assert.equal(session.tenantId, a.salon.id)
      assert.equal(session.salons[0].plan, null)
      assert.equal(session.salons[0].billingRevision, '')
      assert.deepEqual((await oldSession.send('/me')).salons, [])
      const member = find(await a.read(), first.id)
      assert.equal(member.joined, true)
      assert.deepEqual(
        (await tenant.send(a.staff)).members.map((m) => m.id),
        [first.id],
      )
      await tenant.send(staff, 'PATCH', { version: member.version, role: 'manager' }, 403)
      await tenant.send(staff, 'PATCH', { version: member.version, hours }, 403)
      await tenant.send(a.staff + '/export', 'GET', undefined, 403)
      for (const route of [
        '/settings',
        '/payments',
        '/payments/export',
        '/sms/balance',
        '/wallet',
        '/wallet/balance',
      ]) {
        await tenant.send(a.path + route, 'GET', undefined, 404)
      }
      for (const route of [
        '/wallet/withdrawals',
        '/wallet/accounts',
        '/wallet/links',
        '/sms/checkout',
        '/sms/top-up',
      ]) {
        await tenant.send(a.path + route, 'POST', {}, 404)
      }
      await tenant.send(a.path + '/subscription/quote', 'POST', { plan: 'base', months: 1 }, 404)
      await tenant.send(a.path, 'PATCH', { name: 'Blocked' }, 404)
      await tenant.send('/admin', 'GET', undefined, 403)
      const root = client(base)
      assert.equal((await root.login(phone)).salons[0].staff.id, first.id)
      const disabled = await a.edit(member, { enabled: false })
      assert.ok(!disabled.active && disabled.invited)
      await tenant.send('/me', 'GET', undefined, 403)
      assert.deepEqual((await root.send('/me')).salons, [])
      const reenabled = await a.edit(disabled, { enabled: true })
      assert.equal((await root.send('/me')).salons[0].staff.id, member.id)
      const revoked = await a.edit(reenabled, { invited: false })
      assert.ok(!revoked.invited && !revoked.joined)
      await tenant.send(a.staff, 'GET', undefined, 403)
      await root.send(a.staff, 'GET', undefined, 404)
      await a.edit(revoked, { invited: true })
      await tenant.send('/me', 'GET', undefined, 403)
      assert.deepEqual((await root.send('/me')).salons, [])
      await tenant.login(phone)
      assert.deepEqual((await root.send('/me')).salons, [])
      assert.deepEqual(await owner.send(a.path + '/sms/balance'), before)
    },
  )

  await t.test('one owned salon coexists with independent staff grants on other hosts', async () => {
    const account = await newOwner()
    const { owner, phone } = account
    const b = await create('team-north', 'base')
    const c = await create('team-south', 'base')
    const north = await b.invite(phone, { kind: 'employee' })
    // The invitation created a named user after the phone had already been verified.
    // The unfinished signup must not rename this person or inherit staff access.
    await owner.send(
      '/salons',
      'POST',
      { ...salonContact, name: 'سالن من', slug: 'personal', ownerName: account.ownerName },
      401,
    )
    await owner.send('/me', 'GET', undefined, 401)
    const staffOnly = await owner.login(phone)
    assert.equal(staffOnly.user.name, north.name)
    assert.deepEqual(
      staffOnly.salons.map((s) => s.staff.id),
      [north.id],
    )

    // A prior invitation must not consume the account's one ownership slot.
    const a = await create('personal', 'pro', account)
    const south = await c.invite(phone, { kind: 'employee', role: 'reception' })
    const mixed = await owner.login(phone)
    assert.equal(mixed.user.id, staffOnly.user.id)
    assert.equal(mixed.user.name, account.ownerName)
    assert.deepEqual(
      mixed.salons.filter((s) => !s.staff).map((s) => s.id),
      [a.salon.id],
    )
    assert.deepEqual(mixed.salons.flatMap((s) => s.staff?.id ?? []).sort(), [north.id, south.id].sort())
    await owner.send(
      '/salons',
      'POST',
      { name: 'سالن دوم', slug: 'another', ownerName: account.ownerName },
      409,
    )
    await owner.send(a.path + '/settings')
    await owner.send(b.path + '/settings', 'GET', undefined, 404)
    await owner.send(c.staff + '/export', 'GET', undefined, 403)

    const tenant = client(base, 'team-north.localhost')
    const session = await tenant.login(phone)
    assert.deepEqual(
      session.salons.map((s) => s.staff.id),
      [north.id],
    )
    assert.deepEqual(
      (await tenant.send(b.staff)).members.map((m) => m.id),
      [north.id],
    )
    await tenant.send(a.path + '/settings', 'GET', undefined, 404)
    await tenant.send(a.branches, 'POST', { name: 'ممنوع' }, 404)
    await tenant.send(a.staff, 'GET', undefined, 404)
    await tenant.send(c.staff, 'GET', undefined, 404)
    await tenant.send(
      '/salons',
      'POST',
      { name: 'سالن دوم', slug: 'another', ownerName: account.ownerName },
      403,
    )

    await b.edit(north, { invited: false })
    await tenant.send('/me', 'GET', undefined, 403)
    assert.deepEqual(
      (await owner.send('/me')).salons.map((s) => s.id).sort(),
      [a.salon.id, c.salon.id].sort(),
    )
    await a.addBranch('شعبهٔ جدید')
    assert.equal((await a.read()).branches.length, 2)
  })

  await t.test(
    'only a manager responsible for all assigned branches can change a colleague’s shifts and leave',
    async () => {
      const a = await create('staff-roles', 'pro')
      const { owner } = a
      const north = await a.addBranch('شمال')
      const local = await a.add('09121110006')
      const mixed = await a.add('09121110007', { branchIds: [a.main, north] })
      const remote = await a.add('09121110008', { branchIds: [north] })
      const manager = await a.invite('09121110009', { kind: 'employee', role: 'manager' })
      const reception = await a.invite('09121110010', { kind: 'employee', role: 'reception' })
      const peer = await a.add('09121110011', { kind: 'employee', role: 'manager' })
      const lead = client(base)
      const desk = client(base)
      assert.equal((await lead.login(manager.phone)).user.name, manager.name)
      await desk.login(reception.phone)
      const roster = await lead.send(a.staff)
      assert.deepEqual(
        roster.branches.map(({ id }) => id),
        [a.main],
      )
      assert.equal(find(roster, remote.id), undefined)
      assert.equal(find(roster, local.id).canSchedule, true)
      assert.equal(find(roster, mixed.id).canSchedule, false)
      assert.deepEqual(find(roster, mixed.id).branchIds, [a.main])
      const patch = (who, member, payload, expected) =>
        who.send(a.staff + '/' + member.id, 'PATCH', { version: member.version, ...payload }, expected)
      await lead.send(a.staff, 'POST', entry('09121110012', [a.main]), 403)
      await lead.send(a.staff + '/export', 'GET', undefined, 403)
      for (const changes of [
        { role: 'manager' },
        { invited: true },
        { enabled: false },
        { name: 'تغییر نام' },
      ]) {
        await patch(lead, local, changes, 403)
      }
      await patch(lead, mixed, { hours }, 403)
      await patch(lead, peer, { hours }, 403)
      await patch(desk, local, { hours }, 403)
      await patch(lead, local, { hours: week(shift('10:00', '13:00'), shift('12:00', '18:00')) }, 400)
      await patch(lead, local, { exceptions: [leave, leave] }, 400)
      await patch(lead, local, { exceptions: [{ ...leave, start: '2025-02-29' }] }, 400)
      const changed = find(await patch(lead, local, { hours }), local.id)
      assert.deepEqual(changed.hours, hours)
      const after = find(await patch(lead, changed, { exceptions: [leave] }), local.id)
      assert.deepEqual(after.exceptions, [leave])
      assert.deepEqual(find(await a.read(), local.id).exceptions, [leave])
      const deskRoster = await desk.send(a.staff)
      assert.equal(find(deskRoster, remote.id), undefined)
      const colleague = find(deskRoster, local.id)
      assert.ok(!colleague.canSchedule && !colleague.phone && !colleague.exceptions[0].title)
      await a.edit(find(await a.read(), manager.id), { role: 'reception' })
      await patch(lead, after, { hours: null }, 403)
      await owner.send(a.branches + '/' + north, 'PATCH', { enabled: false })
      assert.equal(find(await a.read(), remote.id).active, false)
      assert.equal(find(await a.read(), mixed.id).active, true)
    },
  )

  await t.test(
    'provider slots are atomic across requests, count people once and recover after downgrade or suspension',
    async () => {
      const a = await create('staff-capacity', 'base')
      const { owner } = a
      const providers = []
      for (let n = 0; n < 4; n++) providers.push(await a.add('0912111010' + n))
      const attempts = await Promise.all(
        ['09121110104', '09121110105'].map((phone) => owner.request(a.staff, 'POST', entry(phone, [a.main]))),
      )
      assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 403])
      const employee = await a.add('09121110106', { kind: 'employee' })
      assert.equal((await a.read()).providerLimit, 5)
      await a.edit(employee, { kind: 'provider' }, 403)
      await a.grant('pro')
      const north = await a.addBranch('دفتر دوم')
      const sixth = await a.invite('09121110107', { branchIds: [a.main, north] })
      const person = client(base)
      await person.login(sixth.phone)
      assert.equal((await a.read()).providerLimit, 20)
      await a.grant('base')
      const reduced = await a.read()
      assert.equal(reduced.members.length, 7)
      assert.equal(reduced.members.filter((m) => m.active && m.kind === 'provider').length, 5)
      assert.equal(find(reduced, employee.id).active, true)
      assert.ok(!find(reduced, sixth.id).active && find(reduced, sixth.id).enabled)
      assert.deepEqual((await person.send('/me')).salons, [])
      const paused = await a.edit(providers[0], { enabled: false })
      assert.equal(find(await a.read(), sixth.id).active, true)
      assert.equal((await person.send('/me')).salons[0].staff.id, sixth.id)
      await a.edit(paused, { enabled: true }, 403)
      await a.grant('infinite')
      assert.equal((await a.read()).providerLimit, null)
      await a.edit(paused, { enabled: true })
      await admin.send('/admin' + a.path, 'PATCH', { suspended: true })
      assert.deepEqual((await person.send('/me')).salons, [])
      await owner.send(a.staff, 'POST', entry('09121110108', [a.main]), 403)
      await admin.send('/admin' + a.path, 'PATCH', { suspended: false })
      assert.equal((await person.send('/me')).salons[0].staff.id, sixth.id)
    },
  )

  await t.test(
    'Excel contains the selected salon only, with literal phone and identifier cells and Persian dates',
    async () => {
      const a = await create('staff-report', 'pro')
      const { owner } = a
      const b = await create('staff-other', 'base')
      await b.add('09121110200', { name: 'کاربر محرمانه' })
      for (const sheet of await workbook(owner, a.staff)) {
        assert.equal(sheet.getCell('A5').value, 'هنوز موردی ثبت نشده است.')
      }
      const north = await a.addBranch('شمال')
      const profile = await a.add('09121110201', {
        branchIds: [a.main, north],
        name: 'مریم رستمی',
        specialty: '=1+2',
      })
      const opening = week(shift('10:00', '15:00'))
      await owner.send(a.branches + '/' + a.main, 'PATCH', { hours: opening })
      const update = await a.edit(profile, { hours })
      const special = {
        start: '2025-03-29',
        end: '2025-03-29',
        title: 'شیفت ویژه',
        shifts: [shift('08:00', '12:00')],
      }
      const member = await a.edit(update, { exceptions: [leave, special] })
      const main = (await a.read()).branches.find((b) => b.id === a.main)
      assert.deepEqual(staffScheduleOn(member, main, leave.end).shifts, [])
      assert.deepEqual(staffScheduleOn(member, main, special.start).shifts, [shift('10:00', '12:00')])
      const sheets = await workbook(owner, a.staff)
      for (const sheet of sheets) {
        assert.equal(sheet.getCell('A2').value, a.salon.name)
        sheet.eachRow((row) =>
          row.eachCell((cell) => {
            assert.doesNotMatch(cell.text, /09121110200|محرمانه/)
            assert.notEqual(cell.type, ExcelJS.ValueType.Formula)
          }),
        )
      }
      const [people, schedule, exceptions] = sheets
      assert.equal(people.autoFilter, 'A4:J5')
      assert.equal(people.getCell('A5').type, ExcelJS.ValueType.Number)
      assert.equal(people.getCell('B5').value, profile.name)
      assert.equal(people.getCell('E5').type, ExcelJS.ValueType.String)
      assert.equal(people.getCell('E5').value, '=1+2')
      for (const [key, value] of [
        ['C5', profile.phone],
        ['J5', profile.id],
      ]) {
        const cell = people.getCell(key)
        assert.equal(cell.type, ExcelJS.ValueType.String)
        assert.equal(cell.numFmt, '@')
        assert.equal(cell.value, value)
      }
      assert.equal(schedule.rowCount, 6)
      const shiftsByName = new Map(
        [5, 6].map((n) => [schedule.getCell('C' + n).value, schedule.getCell('F' + n).value]),
      )
      assert.equal(shiftsByName.get(main.name), '۱۰:۰۰ تا ۱۳:۰۰\n۱۴:۰۰ تا ۱۵:۰۰')
      assert.equal(shiftsByName.get('شمال'), '۰۹:۰۰ تا ۱۳:۰۰\n۱۴:۰۰ تا ۱۸:۰۰')
      assert.equal(exceptions.getCell('C5').value, '۱۴۰۴/۰۱/۰۱')
      assert.equal(exceptions.getCell('D5').value, '۱۴۰۴/۰۱/۰۲')
      assert.equal(exceptions.getCell('E5').value, 'مرخصی')
      assert.equal(exceptions.getCell('F6').value, '۰۸:۰۰ تا ۱۲:۰۰')
    },
  )
})

test('staff row policies isolate salons and an expired term immediately cuts off invited accounts', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'miray-staff-'))
  process.env.NODE_ENV = 'test'
  process.env.DATABASE_URL = ''
  process.env.MIRAY_ADMIN_PHONE = adminPhone
  process.env.MIRAY_DATA_DIR = dir
  const { Database } = loadTS('../src/database.ts', import.meta.url)
  const { staffSalons } = loadTS('../src/staff-access.ts', import.meta.url)
  const db = new Database()
  t.after(async () => {
    await db.onModuleDestroy()
    await rm(dir, { recursive: true, force: true })
  })
  await db.onModuleInit()
  const [owner, employee, other] = await db.query(
    "INSERT INTO users(phone,name) VALUES ($1,'نگار رضایی'), ('09121110300','آزاده عظیمی'), ('09121110301','پریسا ملکی') RETURNING id,phone",
    [ownerPhone],
  )
  const [a, b] = await db.scoped({ admin: true })(
    `INSERT INTO salons(owner_id,name,slug,plan,expires_at)
     VALUES ($1,'A','aaa','base',now()+interval '1 month'),($2,'B','bbb','pro',now()+interval '1 month')
     RETURNING id`,
    [owner.id, other.id],
  )
  const q = db.scoped({ ownerId: owner.id, salonId: a.id })
  const [member] = await q(
    `INSERT INTO staff(salon_id,owner_id,name,phone,kind,role,user_id,invited_at)
     VALUES ($1,$2,'آزاده عظیمی',$3,'employee','member',$4,now()) RETURNING id`,
    [a.id, owner.id, employee.phone, employee.id],
  )
  await q('INSERT INTO staff_branches(salon_id,staff_id,branch_id) SELECT salon_id,$1,id FROM branches', [
    member.id,
  ])
  const read = () => staffSalons(db, employee.id, null, false)
  assert.equal((await read())[0].staff.id, member.id)
  for (const scope of [
    {},
    { ownerId: owner.id },
    { ownerId: owner.id, salonId: b.id },
    { ownerId: other.id, salonId: b.id },
    { ownerId: employee.id, salonId: a.id },
    { slug: 'aaa' },
  ]) {
    const other = db.scoped(scope)
    assert.deepEqual(await other('SELECT id FROM staff'), [])
    assert.deepEqual(await other('SELECT staff_id FROM staff_branches'), [])
    assert.deepEqual(await other('UPDATE staff SET enabled=false RETURNING id'), [])
  }
  await q("UPDATE salons SET expires_at=now()-interval '1 second'")
  assert.deepEqual(await read(), [])
  assert.deepEqual(await q('SELECT id FROM staff'), [member])
  await q("UPDATE salons SET expires_at=now()+interval '1 month'")
  assert.equal((await read())[0].staff.id, member.id)
})
