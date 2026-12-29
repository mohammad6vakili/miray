import { useRef, useState, type FormEvent } from 'react'
import { Landmark, Link2 } from 'lucide-react'
import { BankLogo, BankName, MaskedCard } from '@/components/BankIdentity'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, Select, validation } from '@/components/Controls'
import { Input, TomanInput } from '@/components/Inputs'
import { minimumGatewayToman, persianDigits, walletMaxAmount, type SalonWallet } from '@/lib/api'
import { Dialog, Notice } from '../shared'
import { Iban, money } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

export type Mutation = (
  route: string,
  body?: object,
  method?: 'POST' | 'PATCH' | 'DELETE',
) => Promise<(SalonWallet & { createdLinkId?: string }) | null>
type FormProps = { busy: boolean; mutate: Mutation; close: () => void }

type PaymentProps = FormProps & {
  kind: 'withdraw' | 'link'
  wallet: SalonWallet
  done: (createdLinkId?: string) => void
}

export function PaymentForm({ kind, wallet, busy, mutate, close, done }: PaymentProps) {
  const withdraw = kind === 'withdraw'
  const { accounts, available } = wallet
  const [accountId, setAccountId] = useState(accounts.length === 1 ? accounts[0].id : '')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [review, setReview] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<{ key: string; id: string } | null>(null)

  const account = accounts.find((item) => item.id === accountId)
  const minimum = withdraw ? 1 : minimumGatewayToman
  const amountError =
    amount === null
      ? 'مبلغ را وارد کنید.'
      : amount < minimum
        ? 'حداقل مبلغ ' + money(minimum) + ' است.'
        : amount > walletMaxAmount
          ? 'حداکثر مبلغ ' + money(walletMaxAmount) + ' است.'
          : withdraw && amount > available
            ? 'مبلغ از موجودی قابل برداشت بیشتر است.'
            : ''
  const accountError = withdraw && !account ? 'حساب مقصد را انتخاب کنید.' : ''
  const descriptionError = withdraw ? '' : validation.required(description, 'شرح پرداخت', 2)
  const valid = !amountError && !accountError && !descriptionError

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setSubmitted(true)
    if (valid) setReview(true)
    else if (amountError) input.current?.focus()
    else
      event.currentTarget
        .querySelector<HTMLElement>('[aria-haspopup="listbox"], [name="description"]')
        ?.focus()
  }

  async function confirm() {
    if (!valid) return
    const data = withdraw ? { accountId, amount } : { description: description.trim(), amount }
    const key = JSON.stringify(data)
    // A lost response must not turn a retry of the same request into a second withdrawal or invoice.
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    const next = await mutate(withdraw ? '/withdrawals' : '/links', {
      ...data,
      requestId: request.current.id,
    })
    if (next) done(next.createdLinkId)
    else setReview(false)
  }

  return (
    <Dialog title={withdraw ? 'درخواست برداشت' : 'ساخت لینک پرداخت'} close={close} busy={busy}>
      <form className={s.stack} noValidate onSubmit={submit}>
        {withdraw && (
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
        )}
        <label className={s.field}>
          {withdraw ? 'مبلغ برداشت (تومان)' : 'مبلغ پرداخت (تومان)'}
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
        {withdraw ? (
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
        ) : (
          <label className={s.field}>
            شرح پرداخت
            <Input
              name="description"
              required
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
              maxLength={120}
              placeholder="مثلاً بیعانهٔ رزرو نوبت"
              aria-invalid={submitted && !!descriptionError}
              aria-describedby={submitted && descriptionError ? 'wallet-description-error' : undefined}
            />
            <FieldError id="wallet-description-error" message={submitted ? descriptionError : ''} />
          </label>
        )}
        <Notice>
          {withdraw
            ? 'تا زمان واریز به حساب بانکی یا رد درخواست، این مبلغ قابل استفاده نیست.'
            : 'مشتری فقط یک بار می‌تواند با این لینک پرداخت کند. مبلغ را شما تعیین می‌کنید.'}
        </Notice>
        <button className={s.primary} disabled={busy}>
          {withdraw ? 'بررسی درخواست' : 'بررسی لینک پرداخت'}
        </button>
      </form>
      {review && valid && amount !== null && (
        <ConfirmDialog
          title={withdraw ? 'تأیید درخواست برداشت' : 'تأیید لینک پرداخت'}
          icon={withdraw ? Landmark : Link2}
          description={
            withdraw
              ? 'درخواست واریز به این حساب برای میرای ارسال شود؟'
              : 'این مبلغ و توضیحات به مشتری نمایش داده می‌شود.'
          }
          preview={
            <>
              <strong>{money(amount)}</strong>
              <br />
              {withdraw && account ? (
                <>
                  <BankName bank={account.bank} /> · {account.holder}
                  <Iban value={account.iban} />
                </>
              ) : (
                description.trim()
              )}
            </>
          }
          busy={busy}
          confirmLabel={withdraw ? 'ثبت درخواست برداشت' : 'ساخت لینک پرداخت'}
          onCancel={() => setReview(false)}
          onConfirm={confirm}
        />
      )}
    </Dialog>
  )
}
