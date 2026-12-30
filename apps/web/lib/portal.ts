import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import type { SalonPortal } from '../../../packages/contracts'

export async function requestHost() {
  return (await headers()).get('host')?.toLowerCase() ?? ''
}

export function platformSuffix(host: string) {
  const name = host.replace(/:\d+$/, '').replace(/\.$/, '')
  return name === '127.0.0.1' || name === '[::1]' || name === 'localhost' || name.endsWith('.localhost')
    ? 'localhost'
    : process.env.MIRAY_ROOT_DOMAIN?.toLowerCase() || 'getmiray.ir'
}

export function isPlatformHost(host: string) {
  const name = host.replace(/:\d+$/, '').replace(/\.$/, '')
  const suffix = platformSuffix(host)
  return ['localhost', '127.0.0.1', '[::1]', 'getmiray.ir', suffix].some(
    (root) => name === root || name === 'www.' + root,
  )
}

export function platformWebOrigin(host: string) {
  const root = platformSuffix(host)
  const port = host.match(/:\d+$/)?.[0] ?? ''
  return root === 'localhost' ? 'http://localhost' + port : 'https://' + root
}

export function platformContact(host: string) {
  return platformWebOrigin(host) + '/contact'
}

export async function requestPortal(host: string): Promise<SalonPortal | null> {
  if (isPlatformHost(host)) return null
  const response = await fetch('http://127.0.0.1:' + (process.env.API_PORT || '4000') + '/api/portal', {
    headers: { 'x-miray-host': host },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (response.status === 404) notFound()
  if (!response.ok) throw new Error('Could not load the salon.')
  const data = await response.json()
  if (!data.salon) notFound()
  return data.salon
}
