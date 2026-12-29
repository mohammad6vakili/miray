import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { require as loadTS } from 'tsx/cjs/api'

test('RLS blocks unfiltered reads, writes and scope leaks even without controller filters', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'miray-rls-'))
  process.env.NODE_ENV = 'test'
  process.env.DATABASE_URL = ''
  process.env.MIRAY_ADMIN_PHONE = '09120000002'
  process.env.MIRAY_DATA_DIR = dir
  const { Database } = loadTS('../src/database.ts', import.meta.url)
  const db = new Database()
  t.after(async () => {
    await db.onModuleDestroy()
    await rm(dir, { recursive: true, force: true })
  })
  await db.onModuleInit()

  const [role] = await db.query(
    'SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname=current_user',
  )
  assert.equal(role.bypass, false)
  await assert.rejects(db.query("INSERT INTO users(phone) VALUES ('09120000004')"), (err) =>
    ['23502', '23514'].includes(err.code),
  )
  for (const name of ['', '  ', 'نرگس', 'سارا -', 'نام ۱۲', '!! ??', 'مریم ‌']) {
    await assert.rejects(db.query("INSERT INTO users(phone,name) VALUES ('09120000004',$1)", [name]), {
      code: '23514',
    })
  }
  const [alice, bob, clara] = await db.query(
    "INSERT INTO users(phone,name) VALUES ('09120000000','Alice Carter'),('09120000001','Bob Brown'),('09120000003','Clara Smith') RETURNING id",
  )
  const platform = db.scoped({ admin: true })
  const [admin] = await db.query("INSERT INTO users(phone,name) VALUES ($1,'مدیر میرای') RETURNING id", [
    process.env.MIRAY_ADMIN_PHONE,
  ])
  await assert.rejects(
    db.scoped({ ownerId: admin.id })(
      "INSERT INTO salons(owner_id,name,slug) VALUES ($1,'Blocked','blocked')",
      [admin.id],
    ),
    { code: '42501' },
  )
  const [a, b, c] = await platform(
    "INSERT INTO salons(owner_id,name,slug) VALUES ($1,'A','aaa'),($2,'B','bbb'),($3,'C','ccc') RETURNING id, owner_id",
    [alice.id, bob.id, clara.id],
  )
  await assert.rejects(platform('UPDATE salons SET owner_id=$1 WHERE id=$2', [admin.id, a.id]), {
    code: '42501',
  })
  await assert.rejects(
    platform("INSERT INTO salons(owner_id,name,slug) VALUES ($1,'Duplicate','duplicate')", [alice.id]),
    { code: '23505' },
  )
  await assert.rejects(platform('UPDATE salons SET owner_id=$1 WHERE id=$2', [alice.id, b.id]), {
    code: '23505',
  })
  for (const salon of [a, b, c]) {
    await platform("INSERT INTO tickets(salon_id,name,phone,message) VALUES ($1,'demo','000','hello')", [
      salon.id,
    ])
    await platform(
      "INSERT INTO payments(salon_id,actor_id,request_id,plan,months,amount,source) VALUES ($1,$2,$3,'base',1,0,'test')",
      [salon.id, salon.owner_id, randomUUID()],
    )
  }
  const tenant = db.scoped({ ownerId: alice.id, salonId: a.id })
  const owned = db.scoped({ ownerId: alice.id })
  const mismatch = db.scoped({ ownerId: bob.id, salonId: a.id })

  for (const table of ['salons', 'payments', 'tickets']) {
    const sql = 'SELECT ' + (table === 'salons' ? 'id' : 'salon_id AS id') + ' FROM ' + table
    assert.equal((await platform(sql)).length, 3)
    assert.deepEqual(await db.query(sql), [])
    assert.deepEqual(await tenant(sql), [{ id: a.id }])
    assert.deepEqual(await owned(sql), [{ id: a.id }])
    assert.deepEqual(await db.scoped({ ownerId: bob.id })(sql), [{ id: b.id }])
    assert.deepEqual(await mismatch(sql), [])
    assert.deepEqual(await db.query(sql), [])
  }

  assert.deepEqual(await tenant("UPDATE salons SET name='changed' RETURNING id"), [{ id: a.id }])
  await assert.rejects(
    tenant("INSERT INTO tickets(salon_id,name,phone,message) VALUES ($1,'demo','000','blocked')", [b.id]),
    { code: '42501' },
  )
  await assert.rejects(tenant('UPDATE payments SET salon_id=$1', [c.id]), { code: '42501' })
  await assert.rejects(tenant('UPDATE salons SET owner_id=$1', [bob.id]), { code: '42501' })
  assert.deepEqual(await db.query('SELECT id FROM payments'), [])
  assert.deepEqual(await db.scoped({ slug: 'ccc' })('SELECT id FROM salons'), [{ id: c.id }])
  assert.deepEqual(await db.scoped({ slug: 'ccc' })('SELECT id FROM tickets'), [])
  assert.deepEqual(await db.scoped({ contact: true })('SELECT id FROM tickets'), [])
})
