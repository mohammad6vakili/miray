import { redirect } from 'next/navigation'
import { isPlatformHost, platformSuffix, requestHost } from '@/lib/portal'
import { OwnerWizard } from './OwnerWizard'

export default async function CreateSalon() {
  const host = await requestHost()
  if (!isPlatformHost(host)) redirect('/dashboard')
  return <OwnerWizard suffix={platformSuffix(host)} />
}
