import { useRef, useState } from 'react'
import { Check, CircleCheck, Copy, Paperclip, ReceiptText, X } from 'lucide-react'
import { BankName, MaskedCard } from '@/components/BankIdentity'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError, validation } from '@/components/Controls'
import { Textarea } from '@/components/Inputs'
import { WalletFile } from '@/components/WalletFile'
import { Skeleton } from '@/components/Skeleton'
import {
  persianDigits,
  toast,
  walletFileBytes,
  withdrawalLabels,
  type AdminData,
  type WalletAttachment,
  type Withdrawal,
} from '@/lib/api'
import { mobile } from './Records'
import { Badge, dateTime, Details, Dialog, number } from './ui'
import styles from './admin.module.css'
import s from './wallet.module.css'

export type UpdateWallet = (path: string, changes: object, message: string) => Promise<void>
type Props = {
  withdrawal: Withdrawal
  salon?: AdminData['salons'][number]
  busy: boolean
  onClose: () => void
  update: UpdateWallet
}

const tones = { requested: 'amber', approved: 'neutral', rejected: 'red', paid: 'green' } as const
export function WithdrawalStatus({ status }: { status: Withdrawal['status'] }) {
  return <Badge tone={tones[status]}>{withdrawalLabels[status]}</Badge>
}

const formats = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const fileHelp = 'تصویر JPG، PNG، WebP یا فایل PDF تا ' + number(walletFileBytes / 1024 ** 2) + ' مگابایت'

function AccountNumber({ iban }: { iban: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(iban)
      setCopied(true)
    } catch {
      toast('کپی خودکار انجام نشد. شماره شبا را انتخاب و کپی کنید.')
    }
  }
  return (
    <div className={s.iban}>
      <bdi dir="ltr">{persianDigits(iban.replace(/(.{4})/g, '$1 '))}</bdi>
      <button type="button" className={styles.link} onClick={copy} aria-live="polite">
        {copied ? (
          <>
            <Check size={15} />
            کپی شد
          </>
        ) : (
          <>
            <Copy size={15} />
            کپی شبا
          </>
        )}
      </button>
    </div>
  )
}

type Decision = 'approved' | 'paid' | 'rejected'
const buttons = { approved: 'تأیید درخواست', paid: 'ثبت واریز', rejected: 'رد درخواست' }
const success = {
  approved: 'درخواست تأیید شد و در انتظار واریز است.',
  paid: 'واریز ثبت شد. فیش برای سالن قابل مشاهده است.',
  rejected: 'درخواست رد شد و مبلغ به موجودی قابل برداشت سالن برگشت.',
}

export function WithdrawalDialog({ withdrawal: w, salon, busy, onClose, update }: Props) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [attachment, setAttachment] = useState<WalletAttachment>()
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [confirm, setConfirm] = useState<Decision>()
  const fileInput = useRef<HTMLInputElement>(null)
  const reasonInput = useRef<HTMLTextAreaElement>(null)
  const { account } = w
  const amount = number(w.amount) + ' تومان'
  const decision = rejecting
    ? 'rejected'
    : w.status === 'requested'
      ? 'approved'
      : w.status === 'approved'
        ? 'paid'
        : null
  const path = 'wallet/withdrawals/' + w.id

  function changeMode(reject: boolean) {
    setRejecting(reject)
    // Never carry a payment receipt into the rejection note, or vice versa.
    setAttachment(undefined)
    setFileError('')
    setReasonError('')
  }

  function chooseFile(file: File) {
    setAttachment(undefined)
    setFileError('')
    if (
      !formats.includes(file.type) ||
      !file.size ||
      file.size > walletFileBytes ||
      (file.type === 'application/pdf' && !/\.pdf$/i.test(file.name))
    ) {
      setFileError('یک ' + fileHelp + ' انتخاب کنید.')
      return
    }
    if (file.name.length > 180) {
      setFileError('نام فایل را کوتاه‌تر کنید.')
      return
    }
    setReading(true)
    const reader = new FileReader()
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setAttachment({ name: file.name, data: reader.result })
      else setFileError('فایل خوانده نشد. دوباره انتخاب کنید.')
      setReading(false)
    }
    reader.readAsDataURL(file)
  }

  function submit(action: Decision) {
    if (busy || reading) return
    const invalidReason = action === 'rejected' ? validation.required(reason, 'دلیل رد درخواست', 2) : ''
    const invalidFile = fileError || (action === 'paid' && !attachment ? 'فیش واریز را پیوست کنید.' : '')
    setReasonError(invalidReason)
    setFileError(invalidFile)
    if (invalidReason) reasonInput.current?.focus()
    else if (invalidFile) fileInput.current?.focus()
    else setConfirm(action)
  }

  return (
    <>
      <Dialog
        title={rejecting ? 'رد درخواست برداشت' : 'درخواست برداشت'}
        busy={busy}
        onClose={onClose}
        back={
          rejecting
            ? { label: 'بازگشت به درخواست برداشت', onClick: () => changeMode(false), disabled: reading }
            : undefined
        }
      >
        <div className={s.amount}>
          <strong>{amount}</strong>
          <WithdrawalStatus status={w.status} />
        </div>
        <Details
          rows={[
            ['سالن', salon?.name],
            ['موبایل مالک', salon && mobile(salon.owner.phone)],
            ['زمان درخواست', dateTime(w.createdAt)],
            ...(w.status === 'requested' ? [] : [['آخرین تغییر', dateTime(w.updatedAt)] as [string, string]]),
            ['صاحب حساب', account.holder],
            ['بانک مقصد', <BankName key="bank" bank={account.bank} />],
            ...(account.cardLast4
              ? [
                  ['شماره کارت', <MaskedCard key="card" last4={account.cardLast4} />] as [
                    string,
                    React.ReactNode,
                  ],
                ]
              : []),
          ]}
        />
        <AccountNumber iban={account.iban} />
        {w.reason && (
          <>
            <h3>دلیل رد درخواست</h3>
            <p className={styles.message}>{w.reason}</p>
          </>
        )}
        {w.fileName && (
          <>
            <h3>{w.status === 'paid' ? 'فیش واریز' : 'پیوست'}</h3>
            <WalletFile path={'/admin/' + path + '/file'} fileName={w.fileName} />
          </>
        )}
        {decision && (
          <form
            className={s.form}
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              submit(decision)
            }}
          >
            {rejecting && (
              <label>
                دلیل رد درخواست
                <Textarea
                  ref={reasonInput}
                  rows={3}
                  maxLength={500}
                  required
                  disabled={busy}
                  placeholder="توضیحی که به سالن نمایش داده می‌شود"
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setReasonError('')
                  }}
                  aria-invalid={!!reasonError}
                  aria-describedby={reasonError ? 'reason-error' : undefined}
                />
                <FieldError id="reason-error" message={reasonError} />
              </label>
            )}
            {decision === 'paid' && (
              <p className={styles.hint}>پس از واریز بانکی، فیش را برای سالن پیوست و پرداخت را ثبت کنید.</p>
            )}
            {decision !== 'approved' && (
              <div>
                <label>
                  {rejecting ? 'پیوست برای سالن (اختیاری)' : 'فیش واریز'}
                  <span className={s.upload} data-invalid={!!fileError}>
                    <input
                      ref={fileInput}
                      type="file"
                      accept={formats.join(',')}
                      disabled={reading || busy}
                      aria-label={rejecting ? 'پیوست برای سالن' : 'فیش واریز'}
                      aria-required={!rejecting}
                      aria-invalid={!!fileError}
                      aria-describedby={fileError ? 'file-error' : 'file-help'}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ''
                        if (file) chooseFile(file)
                      }}
                    />
                    {attachment?.data.startsWith('data:image/') ? (
                      <img src={attachment.data} width={40} height={40} alt="" />
                    ) : (
                      <Paperclip size={18} />
                    )}
                    {attachment ? (
                      <bdi>{attachment.name}</bdi>
                    ) : reading ? (
                      <span role="status" aria-label="در حال خواندن فایل">
                        <Skeleton width={100} height={14} />
                      </span>
                    ) : (
                      'انتخاب فایل'
                    )}
                    {attachment && <span>تغییر</span>}
                  </span>
                  <span id="file-help" className={styles.hint}>
                    {fileHelp}
                  </span>
                  <FieldError id="file-error" message={fileError} />
                </label>
                {(attachment || (rejecting && fileError)) && (
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() => {
                      setAttachment(undefined)
                      setFileError('')
                    }}
                  >
                    <X size={15} />
                    {attachment ? 'حذف پیوست' : 'ادامه بدون پیوست'}
                  </button>
                )}
              </div>
            )}
            <div className={styles.buttons}>
              {!rejecting && (
                <button
                  type="button"
                  className={styles.warn}
                  disabled={busy || reading}
                  onClick={() => changeMode(true)}
                >
                  رد درخواست
                </button>
              )}
              <button
                type="submit"
                className={rejecting ? styles.danger : styles.primary}
                disabled={busy || reading}
              >
                {decision === 'approved' && <Check size={16} />}
                {buttons[decision]}
              </button>
            </div>
          </form>
        )}
      </Dialog>
      {confirm && (
        <ConfirmDialog
          title={buttons[confirm]}
          confirmLabel={buttons[confirm]}
          icon={confirm === 'rejected' ? X : confirm === 'approved' ? CircleCheck : ReceiptText}
          danger={confirm === 'rejected'}
          description={
            <>
              برداشت <b>{amount}</b> برای «{salon?.name}» به حساب «{account.holder}» با شبای منتهی به{' '}
              {persianDigits(account.iban.slice(-4))}.{' '}
              {confirm === 'approved'
                ? 'درخواست در صف واریز قرار می‌گیرد. واریز بانکی را باید جداگانه انجام دهید.'
                : confirm === 'rejected'
                  ? 'مبلغ به موجودی قابل برداشت سالن برمی‌گردد و دلیل رد برای سالن نمایش داده می‌شود.'
                  : 'این مبلغ را واریز کرده‌اید؟ وضعیت پرداخت قطعی می‌شود و سالن فیش را می‌بیند.'}
            </>
          }
          preview={confirm === 'rejected' ? reason.trim() : confirm === 'paid' ? attachment?.name : undefined}
          busy={busy}
          onCancel={() => setConfirm(undefined)}
          onConfirm={async () => {
            await update(
              path,
              {
                status: confirm,
                from: w.status,
                reason: confirm === 'rejected' ? reason.trim() : undefined,
                attachment,
              },
              success[confirm],
            )
            setConfirm(undefined)
          }}
        />
      )}
    </>
  )
}
