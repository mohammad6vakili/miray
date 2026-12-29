import { useId, useState, type FormEvent } from 'react'
import { CreditCard, Landmark } from 'lucide-react'
import { BankLogo, BankName, MaskedCard } from '@/components/BankIdentity'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, Select } from '@/components/Controls'
import { Input } from '@/components/Inputs'
import {
  bankAccountErrors,
  findBank,
  iranianBanks,
  normalizeIban,
  type BankAccount,
  type BankAccountInput,
} from '@/lib/api'
import { editBankNumber, formatBankNumber, type BankNumberKind } from '@/lib/bank-numbers'
import { Dialog } from '../shared'
import type { Mutation } from './Forms'
import { Iban } from './display'
import s from '../dashboard.module.css'
import w from './Wallet.module.css'

const banks = iranianBanks.map(({ name, aliases }) => ({
  label: name,
  value: name,
  icon: <BankLogo bank={name} />,
  keywords: aliases?.join(' '),
}))

type NumberProps = {
  kind: BankNumberKind
  value: string
  error: string
  onChange: (digits: string) => void
  onBlur: () => void
  disabled: boolean
}

function AccountNumber({ kind, value, error, onChange, onBlur, disabled }: NumberProps) {
  const id = useId()
  const iban = kind === 'iban'
  const display = formatBankNumber(kind, value)
  return (
    <div className={s.field}>
      <label htmlFor={id}>{iban ? 'شماره شبا' : 'شماره کارت'}</label>
      <div className={w.bankNumber} dir="ltr">
        {iban && <span aria-hidden>IR</span>}
        <Input
          id={id}
          name={kind}
          value={display}
          dir="ltr"
          autoComplete="off"
          inputMode="numeric"
          spellCheck={false}
          required
          disabled={disabled}
          placeholder={formatBankNumber(kind, '0'.repeat(iban ? 24 : 16))}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : iban ? id + '-hint' : undefined}
          onBlur={onBlur}
          onChange={(event) => {
            const field = event.currentTarget
            const result = editBankNumber(
              kind,
              field.value,
              field.selectionStart ?? field.value.length,
              value,
              (event.nativeEvent as InputEvent).inputType,
            )
            if (!result) return
            field.value = formatBankNumber(kind, result.digits)
            field.setSelectionRange(result.caret, result.caret)
            onChange(result.digits)
          }}
        />
      </div>
      <FieldError message={error} id={id + '-error'} />
      {iban && !error && (
        <span className={s.subtle} id={id + '-hint'}>
          ۲۴ رقم شبا را با یا بدون IR وارد کنید.
        </span>
      )}
    </div>
  )
}

type Props = {
  accounts: BankAccount[]
  account?: BankAccount
  busy: boolean
  mutate: Mutation
  close: () => void
  saved: () => void
}

export function AccountForm({ accounts, account, busy, mutate, close, saved }: Props) {
  const originalBank = account && findBank(account.bank)?.name
  const [bank, setBank] = useState(originalBank ?? '')
  const [holder, setHolder] = useState(account?.holder ?? '')
  const [iban, setIban] = useState(account ? account.iban.slice(2) : '')
  const [card, setCard] = useState('')
  const [changeCard, setChangeCard] = useState(false)
  const [review, setReview] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [touched, setTouched] = useState({ iban: false, cardNumber: false })
  const normalizedIban = normalizeIban(iban)
  const existingCard = originalBank === bank && account?.iban === normalizedIban ? account.cardLast4 : null
  const keepCard = !!existingCard && !changeCard
  const data: BankAccountInput = {
    bank,
    holder: holder.trim(),
    iban: normalizedIban,
    ...(!keepCard && { cardNumber: card }),
  }
  const errors = bankAccountErrors(data, { allowStoredCard: keepCard })
  if (!errors.iban && accounts.some((item) => item.id !== account?.id && item.iban === data.iban)) {
    errors.iban = 'این شماره شبا قبلاً ثبت شده است.'
  }
  const unchanged = keepCard && account?.holder === data.holder && account.bank === bank
  const valid = !Object.values(errors).some(Boolean)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || unchanged) return
    setSubmitted(true)
    if (!valid) {
      const field = Object.entries(errors).find(([, message]) => message)?.[0]
      event.currentTarget
        .querySelector<HTMLElement>(field === 'bank' ? '[role="combobox"]' : '[name="' + field + '"]')
        ?.focus()
      return
    }
    setReview(true)
  }

  return (
    <Dialog title={account ? 'ویرایش حساب بانکی' : 'افزودن حساب بانکی'} close={close} busy={busy}>
      <form className={s.stack} noValidate onSubmit={submit}>
        <div className={s.field}>
          بانک
          <Select
            label="بانک"
            name="bank"
            value={bank}
            options={banks}
            onChange={setBank}
            placeholder="جست‌وجو و انتخاب بانک"
            searchPlaceholder="جست‌وجوی بانک"
            disabled={busy}
            error={submitted ? errors.bank : ''}
          />
        </div>
        {keepCard ? (
          <div className={s.field}>
            شماره کارت
            <div className={w.storedCard}>
              <CreditCard size={18} aria-hidden />
              <MaskedCard last4={existingCard} />
              <button type="button" className={s.textAction} onClick={() => setChangeCard(true)}>
                تغییر کارت
              </button>
            </div>
          </div>
        ) : (
          <div>
            <AccountNumber
              kind="cardNumber"
              value={card}
              onChange={(value) => {
                setCard(value)
                setChangeCard(true)
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, cardNumber: true }))}
              error={submitted || (touched.cardNumber && card) ? errors.cardNumber : ''}
              disabled={busy}
            />
            {existingCard && (
              <button
                type="button"
                className={s.textAction}
                onClick={() => {
                  setChangeCard(false)
                  setCard('')
                }}
              >
                استفاده از کارت قبلی <MaskedCard last4={existingCard} />
              </button>
            )}
          </div>
        )}
        <AccountNumber
          kind="iban"
          value={iban}
          onChange={setIban}
          onBlur={() => setTouched((prev) => ({ ...prev, iban: true }))}
          error={submitted || (touched.iban && iban) ? errors.iban : ''}
          disabled={busy}
        />
        <label className={s.field}>
          نام صاحب حساب
          <Input
            name="holder"
            value={holder}
            onChange={(event) => setHolder(event.currentTarget.value)}
            required
            maxLength={100}
            disabled={busy}
            autoComplete="off"
            placeholder="مطابق اطلاعات بانکی"
            aria-invalid={submitted && !!errors.holder}
            aria-describedby={submitted && errors.holder ? 'holder-error' : undefined}
          />
          <FieldError id="holder-error" message={submitted ? errors.holder : ''} />
        </label>
        <div className={s.actions}>
          <button type="button" className={s.secondary} onClick={close} disabled={busy}>
            انصراف
          </button>
          <button type="submit" className={s.primary + ' ' + s.grow} disabled={busy || unchanged}>
            {account ? 'ذخیره تغییرات' : 'ثبت حساب بانکی'}
          </button>
        </div>
      </form>
      {review && valid && (
        <ConfirmDialog
          title={account ? 'تأیید تغییر حساب' : 'تأیید حساب بانکی'}
          icon={Landmark}
          busy={busy}
          description="مبلغ برداشت به این شبا واریز می‌شود. از شماره کارت فقط چهار رقم آخر ذخیره می‌شود."
          preview={
            <div className={w.accountReview} dir="rtl">
              <strong>
                <BankName bank={bank} />
              </strong>
              <MaskedCard last4={keepCard ? existingCard : card.slice(-4)} />
              <span>{data.holder}</span>
              <Iban value={data.iban} />
            </div>
          }
          confirmLabel={account ? 'تأیید تغییرات' : 'تأیید و ثبت'}
          onCancel={() => setReview(false)}
          onConfirm={async () => {
            const result = account
              ? await mutate('/accounts/' + account.id, data, 'PATCH')
              : await mutate('/accounts', data)
            if (result) saved()
            else setReview(false)
          }}
        />
      )}
    </Dialog>
  )
}
