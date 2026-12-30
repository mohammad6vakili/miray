'use client'

import { useDashboard } from '../shared'
import { AccountProfile } from './AccountProfile'

export default function Account() {
  const { user, customer, refresh, saveProfile } = useDashboard()
  return <AccountProfile user={user} customer={!!customer} refresh={refresh} saveProfile={saveProfile} />
}
