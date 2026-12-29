import { useRef, useState, type FormEvent } from 'react'
import { Landmark, Link2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, Select, validation } from '@/components/Controls'
import { Input, TomanInput } from '@/components/Inputs'
import {
  minimumGatewayToman,
  normalizeIban,
  persianDigits,
  validIban,
  walletMaxAmount,
  type BankAccount,
  type SalonWallet,
} from '@/lib/api'
import { Dialog, Notice, useValidation } from '../shared'
import { Iban, money } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

export type Mutation = (
  route: string,
  body?: object,
) => Promise<(SalonWallet & { createdLinkId?: string }) | null>
type FormProps = { busy: boolean; mutate: Mutation; close: () => void }

export function AccountForm({
  accounts,
  busy,
  mutate,
  close,
  added,
}: FormProps & { accounts: BankAccount[]; added: () => void }) {
  const [review, setReview] = useState<Omit<BankAccount, 'id'> | null>(null)
  const fields = useValidation({
    bank: (value) => validation.required(value, 'نام بانک', 2),
    holder: (value) => validation.required(value, 'نام صاحب حساب', 2),
    iban: (value) =>
      !validIban(value)
        ? 'شماره شبای معتبر ایران را وارد کنید.'
        : accounts.some((account) => account.iban === normalizeIban(value))
          ? 'این شماره شبا قبلاً ثبت شده است.'
          : '',
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !fields.validate(event.currentTarget)) return
    const data = new FormData(event.currentTarget)
    setReview({
      bank: String(data.get('bank')).trim(),
      holder: String(data.get('holder')).trim(),
      iban: normalizeIban(String(data.get('iban'))),
    })
  }

  return (
    <Dialog title="افزودن حساب بانکی" close={close} busy={busy}>
      <form className={s.stack} noValidate onSubmit={submit}>
        <label className={s.field}>
          نام بانک
          <Input required maxLength={60} placeholder="مثلاً بانک ملت" {...fields.input('bank')} />
          {fields.message('bank')}
        </label>
        <label className={s.field}>
          نام صاحب حساب
          <Input
            required
            maxLength={100}
            placeholder="مطابق اطلاعات حساب بانکی"
            {...fields.input('holder')}
          />
          {fields.message('holder')}
        </label>
        <label className={s.field}>
          شماره شبا
          <Input
            required
            autoComplete="off"
            inputMode="numeric"
            dir="ltr"
            placeholder="IR00 0000 0000 0000 0000 0000 00"
            {...fields.input('iban')}
          />
          {fields.message('iban')}
          <span className={s.subtle}>۲۴ رقم شبا را با یا بدون IR وارد کنید.</span>
        </label>
        <button className={s.primary} disabled={busy}>
          ثبت حساب بانکی
        </button>
      </form>
      {review && (
        <ConfirmDialog
          title="تأیید حساب بانکی"
          icon={Landmark}
          busy={busy}
          description="قبل از ثبت، نام صاحب حساب و شماره شبا را بررسی کنید."
          preview={
            <>
              {review.bank} · {review.holder}
              <Iban value={review.iban} />
            </>
          }
          confirmLabel="تأیید و ثبت"
          onCancel={() => setReview(null)}
          onConfirm={async () => {
            if (await mutate('/accounts', review)) added()
            else setReview(null)
          }}
        />
      )}
    </Dialog>
  )
}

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
              value={accountId}
              onChange={setAccountId}
              options={accounts.map((item) => ({
                value: item.id,
                label: item.bank + ' · ' + item.holder + ' · ' + persianDigits(item.iban.slice(-4)),
              }))}
              error={submitted ? accountError : ''}
            />
            {account && <Iban value={account.iban} />}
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
                  {account.bank} · {account.holder}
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
