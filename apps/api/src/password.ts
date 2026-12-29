import { BadRequestException } from '@nestjs/common'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { passwordError } from '../../../packages/contracts/index.js'

const settings = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const format = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{64})$/

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, settings, (error, key) => (error ? reject(error) : resolve(key)))
  })
}

export async function hashPassword(value: unknown) {
  const password = typeof value === 'string' ? value : ''
  const error = passwordError(password)
  if (error) throw new BadRequestException(error)
  const salt = randomBytes(16)
  const hash = await derive(password, salt)
  return 'scrypt-v1:' + salt.toString('hex') + ':' + hash.toString('hex')
}

export async function matchesPassword(value: unknown, saved: string | null | undefined) {
  if (typeof value !== 'string' || value.length > 256 || !value.length) return false
  const parsed = saved && format.exec(saved)
  const key = await derive(value, parsed ? Buffer.from(parsed[1], 'hex') : Buffer.alloc(16))
  return !!parsed && timingSafeEqual(key, Buffer.from(parsed[2], 'hex'))
}
