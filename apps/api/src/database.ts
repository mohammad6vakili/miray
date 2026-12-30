import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { PGlite } from '@electric-sql/pglite'
import { Pool } from 'pg'
import { mkdir, readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { root } from './env.js'
import { hashPassword } from './password.js'
import { fullName, phone } from './validation.js'

export type Query = <Row>(sql: string, values?: unknown[]) => Promise<Row[]>
type Execute = (sql: string) => Promise<unknown>
type Scope =
  | { ownerId: string; salonId?: string | null }
  | { walletUserId: string; ownerId?: string; salonId?: string }
  | { staffUserId: string; salonId: string | null }
  | { admin: true }
  | { slug: string }
  | { domain: string; domainPlans: string }
  | { contact: true }
  | { launchHash: string }
  | { launchSession: string }
  | { customerUserId: string; salonId: string }

const apiDir = join(root, 'apps/api')

@Injectable()
export class Database implements OnModuleInit, OnModuleDestroy {
  private pool?: Pool
  private local?: PGlite

  async onModuleInit() {
    const connectionString = process.env.DATABASE_URL
    if (connectionString) {
      this.pool = new Pool({ connectionString })
    } else {
      if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL is required in production')
      const dir = process.env.MIRAY_DATA_DIR || join(apiDir, '.data')
      await mkdir(dir, { recursive: true })
      this.local = new PGlite(dir)
      await this.local.waitReady
    }

    const migrations = join(apiDir, 'migrations')
    await this.run(async (query, exec) => {
      if (this.pool) {
        const [role] = await query<{ bypass: boolean }>(
          'SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname=current_user',
        )
        if (role.bypass) throw new Error('DATABASE_URL must use a non-superuser role without BYPASSRLS')
        await query('SELECT pg_advisory_xact_lock(194381)')
      }
      await exec(
        'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
      )
      for (const name of (await readdir(migrations)).filter((file) => file.endsWith('.sql')).sort()) {
        if ((await query('SELECT 1 FROM migrations WHERE name=$1', [name])).length) continue
        await exec(await readFile(join(migrations, name), 'utf8'))
        await query('INSERT INTO migrations(name) VALUES ($1)', [name])
      }
      if (this.local) {
        // PGlite boots as a superuser. Restrict all application transactions, even in development.
        if (!(await query("SELECT 1 FROM pg_roles WHERE rolname='miray_app'")).length) {
          await exec('CREATE ROLE miray_app NOLOGIN NOSUPERUSER NOBYPASSRLS')
        }
        await exec(
          'GRANT SELECT, INSERT, UPDATE, DELETE ON users, sessions, otp_requests, salons, branches, payments, subscription_quotes, tickets, demos TO miray_app',
        )
        await exec(
          'GRANT SELECT, INSERT, UPDATE (state,ref_id,updated_at) ON subscription_checkouts TO miray_app',
        )
        await exec('GRANT SELECT, INSERT ON wallet_entries TO miray_app')
        await exec('GRANT SELECT, INSERT, UPDATE (state,ref_id) ON wallet_deposits TO miray_app')
        await exec('GRANT SELECT, INSERT, UPDATE (removed_at) ON bank_accounts TO miray_app')
        await exec(
          'GRANT SELECT, INSERT, UPDATE (status, approved_at, approved_by, resolved_by, reason, file_name, attachment, updated_at) ON wallet_withdrawals TO miray_app',
        )
        await exec('GRANT SELECT ON payment_links, customer_checkouts TO miray_app')
        await exec('GRANT SELECT, INSERT, UPDATE (state,ref_id) ON sms_checkouts TO miray_app')
        await exec('GRANT SELECT, INSERT, UPDATE ON staff TO miray_app')
        await exec('GRANT SELECT, INSERT, DELETE ON salon_launches TO miray_app')
        await exec('GRANT UPDATE (token_hash, expires_at, redeemed_at) ON salon_launches TO miray_app')
        await exec('GRANT SELECT, INSERT ON salon_customers TO miray_app')
        await exec('GRANT SELECT, INSERT, DELETE ON staff_branches TO miray_app')
        await exec('GRANT SELECT, INSERT ON sms_payments, sms_usage TO miray_app')
        await exec('GRANT UPDATE (status) ON sms_usage TO miray_app')
      }
      const initialPassword = process.env.MIRAY_ADMIN_INITIAL_PASSWORD
      if (initialPassword && process.env.MIRAY_ADMIN_PHONE) {
        const mobile = phone(process.env.MIRAY_ADMIN_PHONE)
        const [account] = await query<{ password_hash: string | null }>(
          'SELECT password_hash FROM users WHERE phone=$1',
          [mobile],
        )
        if (!account?.password_hash) {
          await query(
            `INSERT INTO users(phone,name,password_hash) VALUES ($1,$2,$3)
             ON CONFLICT(phone) DO UPDATE SET password_hash=excluded.password_hash WHERE users.password_hash IS NULL`,
            [
              mobile,
              fullName(process.env.MIRAY_ADMIN_NAME || 'مدیر میرای'),
              await hashPassword(initialPassword),
            ],
          )
        }
      }
    })
  }

  scoped(scope?: Scope): Query {
    return <Row>(sql: string, values?: unknown[]) =>
      this.transaction((query) => query<Row>(sql, values), scope)
  }

  query = this.scoped()

  transaction<T>(
    work: (query: Query) => Promise<T>,
    scope?: Scope,
    isolation?: 'repeatable read',
  ): Promise<T> {
    return this.run(async (query, exec) => {
      if (isolation === 'repeatable read') await exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      if (this.local) await exec('SET LOCAL ROLE miray_app')
      await query("SELECT set_config('miray.scope',$1,true)", [
        JSON.stringify({ ...scope, adminPhone: process.env.MIRAY_ADMIN_PHONE }),
      ])
      return work(query)
    })
  }

  private async run<T>(work: (query: Query, exec: Execute) => Promise<T>): Promise<T> {
    if (this.local) {
      return this.local.transaction((tx) => {
        const query: Query = async <Row>(sql: string, values?: unknown[]) =>
          (await tx.query<Row>(sql, values)).rows
        return work(query, (sql) => tx.exec(sql))
      })
    }
    const client = await this.pool!.connect()
    try {
      await client.query('BEGIN')
      const result = await work(
        async (sql, values) => (await client.query(sql, values)).rows,
        (sql) => client.query(sql),
      )
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async onModuleDestroy() {
    await this.pool?.end()
    await this.local?.close()
  }
}
