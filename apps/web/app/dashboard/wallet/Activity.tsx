import { useState, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, Clock3, ReceiptText } from 'lucide-react'
import { BankName, MaskedCard } from '@/components/BankIdentity'
import { WalletFile } from '@/components/WalletFile'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import tabStyles from '@/components/UnderlineTabs.module.css'
import {
  persianDigits,
  withdrawalLabels,
  type SalonWallet,
  type WalletEntry,
  type Withdrawal,
} from '@/lib/api'
import { dateTime, Dialog, Notice } from '../shared'
import { Iban, money } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

const tabs = {
  all: 'گردش حساب',
  deposits: 'واریزی‌ها',
  withdrawals: 'برداشت‌ها',
}
const empty = {
  all: 'هنوز تراکنشی ثبت نشده است.',
  deposits: 'واریزی‌ها پس از تأیید درگاه اینجا نمایش داده می‌شوند.',
  withdrawals: 'هنوز درخواست برداشتی ثبت نکرده‌اید.',
}
const labels = {
  customer: 'واریز مشتری',
  deposit: 'افزایش موجودی',
  subscription: 'پرداخت اشتراک',
  sms: 'شارژ پیامک',
  hold: 'ثبت درخواست برداشت',
  release: 'بازگشت مبلغ برداشت',
  withdrawal: 'واریز به حساب بانکی',
}
export type ActivityTab = keyof typeof tabs
export type Detail = { type: 'entry' | 'withdrawal'; id: string }
const increase = (entry: WalletEntry) =>
  entry.kind === 'customer' || entry.kind === 'deposit' || entry.kind === 'release'

function Row({
  title,
  date,
  amount,
  badge,
  icon,
  open,
  subtitle,
}: {
  title: string
  date: string
  amount: number
  badge?: ReactNode
  icon: ReactNode
  open: () => void
  subtitle?: string
}) {
  return (
    <button className={w.record} onClick={open}>
      {icon}
      <span className={w.title}>
        {title}
        {subtitle && <span>{subtitle}</span>}
      </span>
      <span className={w.date}>{dateTime(date)}</span>
      <b className={w.amount}>{money(amount)}</b>
      {badge}
      <ChevronLeft size={17} aria-hidden />
    </button>
  )
}

function Status({ status }: { status: Withdrawal['status'] }) {
  return (
    <span className={s.badge + ' ' + w.status} data-status={status}>
      {withdrawalLabels[status]}
    </span>
  )
}

export function Activity({
  wallet,
  tab,
  setTab,
  show,
}: {
  wallet: SalonWallet | null
  tab: ActivityTab
  setTab: (next: ActivityTab) => void
  show: (value: Detail) => void
}) {
  const [count, setCount] = useState(10)
  const { entries: all = [], withdrawals = [] } = wallet ?? {}
  const entries =
    tab === 'deposits' ? all.filter((entry) => entry.kind === 'customer' || entry.kind === 'deposit') : all
  const total = tab === 'withdrawals' ? withdrawals.length : entries.length
  return (
    <section className={s.panel + ' ' + w.history} aria-label="سوابق کیف پول">
      <div className={tabStyles.tabs} role="group" aria-label="نمایش سوابق">
        {(Object.keys(tabs) as ActivityTab[]).map((key) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key)
              setCount(10)
            }}
          >
            {tabs[key]}
          </button>
        ))}
      </div>
      {!wallet ? (
        <SkeletonGroup label="در حال دریافت سوابق کیف پول">
          {['65%', '48%'].map((width) => (
            <div key={width} className={w.record}>
              <Skeleton width={36} height={36} radius={11} />
              <Skeleton className={w.title} width={'min(' + width + ', 190px)'} />
              <Skeleton className={w.date} width={92} />
              <Skeleton className={w.amount} width={76} />
            </div>
          ))}
        </SkeletonGroup>
      ) : (
        !total && (
          <div className={w.empty}>
            <ReceiptText size={26} strokeWidth={1.6} />
            <p>{empty[tab]}</p>
          </div>
        )
      )}
      {tab === 'withdrawals'
        ? withdrawals.slice(0, count).map((item) => (
            <Row
              key={item.id}
              date={item.createdAt}
              amount={item.amount}
              title={item.account.bank}
              subtitle={item.account.holder}
              icon={
                <span className={s.icon}>
                  <ArrowUpRight size={18} />
                </span>
              }
              badge={<Status status={item.status} />}
              open={() => show({ type: 'withdrawal', id: item.id })}
            />
          ))
        : entries.slice(0, count).map((item) => (
            <Row
              key={item.id}
              date={item.createdAt}
              amount={item.amount}
              title={labels[item.kind]}
              subtitle={item.kind === 'customer' ? item.description : undefined}
              icon={
                increase(item) ? (
                  <span className={s.icon + ' ' + s.active}>
                    <ArrowDownLeft size={18} />
                  </span>
                ) : (
                  <span className={s.icon + ' ' + (item.kind === 'hold' ? s.violet : s.rose)}>
                    {item.kind === 'hold' ? <Clock3 size={18} /> : <ArrowUpRight size={18} />}
                  </span>
                )
              }
              open={() => show({ type: 'entry', id: item.id })}
            />
          ))}
      {total > count && (
        <button className={s.textAction + ' ' + s.full} onClick={() => setCount(count + 10)}>
          نمایش بیشتر
        </button>
      )}
    </section>
  )
}

export function Details({
  detail,
  wallet,
  path,
  close,
}: {
  detail: Detail
  wallet: SalonWallet
  path: string
  close: () => void
}) {
  const entry = detail.type === 'entry' ? wallet.entries.find((item) => item.id === detail.id) : null
  const withdrawalId = detail.type === 'withdrawal' ? detail.id : entry?.referenceId
  const withdrawal = withdrawalId && wallet.withdrawals.find((item) => item.id === withdrawalId)
  const record = entry || withdrawal
  const refId = entry?.refId
  const title = entry
    ? entry.kind === 'customer'
      ? 'رسید واریز مشتری'
      : labels[entry.kind]
    : 'جزئیات برداشت'
  if (!record) return null
  return (
    <Dialog title={title} close={close}>
      <div className={s.stack}>
        <dl className={s.details}>
          <div>
            <dt>مبلغ</dt>
            <dd>{money(record.amount)}</dd>
          </div>
          <div>
            <dt>{entry ? 'زمان تراکنش' : 'زمان ثبت'}</dt>
            <dd>{dateTime(record.createdAt)}</dd>
          </div>
          {entry?.description && (
            <div>
              <dt>بابت</dt>
              <dd>{entry.description}</dd>
            </div>
          )}
          {refId && (
            <div>
              <dt>کد پیگیری</dt>
              <dd>
                <bdi dir="ltr">{persianDigits(refId)}</bdi>
              </dd>
            </div>
          )}
          {withdrawal && (
            <>
              <div>
                <dt>وضعیت برداشت</dt>
                <dd>
                  <Status status={withdrawal.status} />
                </dd>
              </div>
              {withdrawal.status !== 'requested' && (
                <div>
                  <dt>آخرین تغییر</dt>
                  <dd>{dateTime(withdrawal.updatedAt)}</dd>
                </div>
              )}
              <div>
                <dt>بانک</dt>
                <dd>
                  <BankName bank={withdrawal.account.bank} />
                </dd>
              </div>
              <div>
                <dt>صاحب حساب</dt>
                <dd>{withdrawal.account.holder}</dd>
              </div>
              {withdrawal.account.cardLast4 && (
                <div>
                  <dt>شماره کارت</dt>
                  <dd>
                    <MaskedCard last4={withdrawal.account.cardLast4} />
                  </dd>
                </div>
              )}
              <div>
                <dt>شماره شبا</dt>
                <dd>
                  <Iban value={withdrawal.account.iban} />
                </dd>
              </div>
            </>
          )}
        </dl>
        {withdrawal && withdrawal.status === 'rejected' && (
          <Notice kind="error">
            {withdrawal.reason && (
              <>
                <strong>دلیل رد درخواست</strong>
                <br />
                {withdrawal.reason}
                <br />
              </>
            )}
            مبلغ به موجودی قابل برداشت برگشت.
          </Notice>
        )}
        {withdrawal && withdrawal.fileName && (
          <WalletFile
            path={path + '/withdrawals/' + withdrawal.id + '/file'}
            fileName={withdrawal.fileName}
          />
        )}
      </div>
    </Dialog>
  )
}
