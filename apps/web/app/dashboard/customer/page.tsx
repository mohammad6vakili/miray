'use client'

import Link from 'next/link'
import { ChevronLeft, CircleUserRound, Wallet } from 'lucide-react'
import { PageTitle, useDashboard } from '../shared'
import s from '../dashboard.module.css'

export default function CustomerPage() {
  const { user, customer } = useDashboard()
  return (
    <div className={s.narrow}>
      <PageTitle title={'سلام، ' + user.name} description={'حساب شما در ' + customer?.name} />
      <section className={s.panel + ' ' + s.stack}>
        <Link className={s.secondary} href="/dashboard/account">
          <CircleUserRound size={18} /> حساب کاربری <ChevronLeft size={16} />
        </Link>
        <Link className={s.secondary} href="/dashboard/account/wallet">
          <Wallet size={18} /> کیف پول شخصی <ChevronLeft size={16} />
        </Link>
      </section>
    </div>
  )
}
