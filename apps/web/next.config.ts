import type { NextConfig } from 'next'
import { existsSync } from 'node:fs'

if (existsSync('../../.env')) process.loadEnvFile('../../.env')

const config: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  allowedDevOrigins: ['*.localhost'],
  async redirects() {
    return [{ source: '/dashboard/support', destination: '/contact', permanent: false }]
  },
}
export default config
