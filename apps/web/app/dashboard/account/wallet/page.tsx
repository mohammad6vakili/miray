'use client'

import { accountHref } from '@/lib/salon-routes'
import { PageTitle, useDashboard } from '../../shared'
import { DepositHistory, PersonalBalance, useWalletDeposits } from '../../wallet/Deposits'
import s from '../../dashboard.module.css'

const path = '/me/wallet'

function PersonalWallet() {
  const { view } = useDashboard()
  const { data, error, reload } = useWalletDeposits(path)
  return (
    <div className={s.narrow}>
      <PageTitle title="کیف پول شخصی" back={{ href: accountHref(view), label: 'بازگشت به حساب کاربری' }} />
      <div className={s.stack}>
        <PersonalBalance data={data} failed={!!error} path={path} settled={reload} />
        <DepositHistory path={path} data={data} error={error} reload={reload} settled={reload} />
      </div>
    </div>
  )
}

export default function PersonalWalletPage() {
  const { user } = useDashboard()
  return <PersonalWallet key={user.id} />
}
