import { platformSuffix, requestHost } from '@/lib/portal'
import { OwnerWizard } from './OwnerWizard'

export default async function CreateSalon() {
  return <OwnerWizard suffix={platformSuffix(await requestHost())} />
}
