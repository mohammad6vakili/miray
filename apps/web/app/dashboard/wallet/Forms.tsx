import { useRef, useState, type FormEvent } from 'react'
import { Landmark } from 'lucide-react'
import { BankLogo, BankName, MaskedCard } from '@/components/BankIdentity'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, Select } from '@/components/Controls'
import { TomanInput } from '@/components/Inputs'
import { persianDigits, walletMaxAmount, type SalonWallet } from '@/lib/api'
import { Dialog, Notice } from '../shared'
import { Iban, money } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

export type Mutation = (
  route: string,
  body?: object,
  method?: 'POST' | 'PATCH' | 'DELETE',
) => Promise<SalonWallet | null>
type FormProps = { busy: boolean; mutate: Mutation; close: () => void }

type WithdrawalProps = FormProps & {
  wallet: SalonWallet
  done: () => void
}

export function WithdrawalForm({ wallet, busy, mutate, close, done }: WithdrawalProps) {
  const { accounts, available } = wallet
  const [accountId, setAccountId] = useState(accounts.length === 1 ? accounts[0].id : '')
  const [amount, setAmount] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [review, setReview] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<{ key: string; id: string } | null>(null)

  const account = accounts.find((item) => item.id === accountId)
  const amountError =
    amount === null
      ? 'مبلغ را وارد کنید.'
      : amount < 1
        ? 'مبلغ را وارد کنید.'
        : amount > walletMaxAmount
          ? 'حداکثر مبلغ ' + money(walletMaxAmount) + ' است.'
          : amount > available
            ? 'مبلغ از موجودی قابل برداشت بیشتر است.'
            : ''
  const accountError = !account ? 'حساب مقصد را انتخاب کنید.' : ''
  const valid = !amountError && !accountError

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setSubmitted(true)
    if (valid) setReview(true)
    else if (amountError) input.current?.focus()
    else event.currentTarget.querySelector<HTMLElement>('[aria-haspopup="listbox"]')?.focus()
  }

  async function confirm() {
    if (!valid) return
    const data = { accountId, amount }
    const key = JSON.stringify(data)
    // A lost response must not turn a retry of the same request into a second withdrawal.
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    const next = await mutate('/withdrawals', {
      ...data,
      requestId: request.current.id,
    })
    if (next) done()
    else setReview(false)
  }

  return (
    <Dialog title="درخواست برداشت" close={close} busy={busy}>
      <form className={s.stack} noValidate onSubmit={submit}>
        <div className={s.between + ' ' + w.available}>
          <span>
            قابل برداشت <b>{money(available)}</b>
          </span>
          {available > 0 && available <= walletMaxAmount && (
            <button type="button" className={s.textAction} onClick={() => setAmount(available)}>
              کل موجودی
            </button>
          )}
        </div>
        <label className={s.field}>
          مبلغ برداشت (تومان)
          <TomanInput
            className={w.toman}
            ref={input}
            required
            autoComplete="off"
            placeholder="مثلاً ۵۰۰٬۰۰۰"
            value={amount}
            onValueChange={setAmount}
            aria-invalid={submitted && !!amountError}
            aria-describedby={submitted && amountError ? 'wallet-amount-error' : undefined}
          />
          <FieldError id="wallet-amount-error" message={submitted ? amountError : ''} />
        </label>
        <div className={s.field}>
          حساب مقصد
          <Select
            label="حساب مقصد"
            searchPlaceholder="جست‌وجوی بانک، شبا یا صاحب حساب"
            value={accountId}
            onChange={setAccountId}
            options={accounts.map((item) => ({
              value: item.id,
              icon: <BankLogo bank={item.bank} />,
              keywords: item.iban,
              selectedLabel: item.bank,
              label: item.bank + ' · شبای ' + persianDigits(item.iban.slice(-4)) + ' · ' + item.holder,
            }))}
            error={submitted ? accountError : ''}
          />
          {account && (
            <div className={w.destination}>
              <span>{account.holder}</span>
              {account.cardLast4 && (
                <span>
                  کارت <MaskedCard last4={account.cardLast4} />
                </span>
              )}
              <Iban value={account.iban} />
            </div>
          )}
        </div>
        <Notice>تا زمان واریز به حساب بانکی یا رد درخواست، این مبلغ قابل استفاده نیست.</Notice>
        <button className={s.primary} disabled={busy}>
          بررسی درخواست
        </button>
      </form>
      {review && valid && amount !== null && (
        <ConfirmDialog
          title="تأیید درخواست برداشت"
          icon={Landmark}
          description="درخواست واریز به این حساب برای میرای ارسال شود؟"
          preview={
            <>
              <strong>{money(amount)}</strong>
              <br />
              {account && (
                <>
                  <BankName bank={account.bank} /> · {account.holder}
                  <Iban value={account.iban} />
                </>
              )}
            </>
          }
          busy={busy}
          confirmLabel="ثبت درخواست برداشت"
          onCancel={() => setReview(false)}
          onConfirm={confirm}
        />
      )}
    </Dialog>
  )
}
