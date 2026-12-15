import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

export const root = basename(process.cwd()) === 'api' ? join(process.cwd(), '../..') : process.cwd()
const envFile = join(root, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

export const production = process.env.NODE_ENV === 'production'
