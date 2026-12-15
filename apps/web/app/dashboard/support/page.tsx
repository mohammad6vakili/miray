'use client'

import { Textarea } from '@/components/Inputs'
import { useState, type FormEvent } from 'react'
import { Headset, RefreshCw, Send } from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { api, type Ticket } from '@/lib/api'
import { validation } from '@/components/Controls'
import { date, handleFailure, useValidation, Loading, Notice, PageTitle, useDashboard } from '../shared'
import { useCollection } from '../useCollection'
import s from '../dashboard.module.css'

export default function Support() {
  const { salon } = useDashboard()
  const path = '/salons/' + salon!.id + '/tickets'
  const { items, error, reload } = useCollection<Ticket>(path)
  const [message, setMessage] = useState('')
  const fields = useValidation({ message: (value) => validation.required(value, 'پیام') })
  const [reviewing, setReviewing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !fields.validate(event.currentTarget)) return
    setReviewing(true)
  }

  async function send() {
    if (busy) return
    setBusy(true)
    try {
      await api(path, 'POST', { message: message.trim() })
      setReviewing(false)
      setSent(true)
      setMessage('')
      await reload()
    } catch (err) {
      handleFailure(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.narrow}>
      <PageTitle
        title="پشتیبانی"
        description="پیام خود را برای تیم میرای بفرستید و پاسخ را همین‌جا ببینید."
      />
      <div className={s.stack}>
        <form noValidate className={s.panel + ' ' + s.stack} onSubmit={submit}>
          <label className={s.field}>
            پیام شما
            <Textarea
              {...fields.input('message')}
              value={message}
              required
              maxLength={3000}
              rows={4}
              disabled={busy}
              placeholder="درباره چه چیزی به راهنمایی نیاز دارید؟"
              onChange={(event) => {
                setMessage(event.target.value)
                setSent(false)
              }}
            />
            {fields.message('message')}
          </label>
          {sent && <Notice kind="success">پیام شما به پشتیبانی رسید.</Notice>}
          <div>
            <button className={s.primary} disabled={busy}>
              <Send size={17} /> {busy ? 'در حال ارسال…' : 'ارسال پیام'}
            </button>
          </div>
        </form>
        {reviewing && (
          <ConfirmDialog
            title="ارسال پیام به پشتیبانی"
            icon={Send}
            description={<>پیام زیر از طرف «{salon?.name}» برای تیم میرای ارسال می‌شود.</>}
            preview={message.trim()}
            confirmLabel="ارسال پیام"
            onConfirm={send}
            onCancel={() => setReviewing(false)}
            busy={busy}
          />
        )}
        <section className={s.panel}>
          <div className={s.between}>
            <h2>پیام‌های شما</h2>
            <button className={s.textAction} onClick={reload}>
              <RefreshCw size={16} /> به‌روزرسانی
            </button>
          </div>
          <Notice kind="error">{error}</Notice>
          {!items && !error && <Loading />}
          {items?.length === 0 && <p className={s.empty}>هنوز پیامی نفرستاده‌اید.</p>}
          {items?.map((ticket) => (
            <article className={s.message} key={ticket.id}>
              <div className={s.between}>
                <time className={s.subtle} dateTime={ticket.createdAt}>
                  {date(ticket.createdAt)}
                </time>
                <span className={s.badge + (ticket.reply ? ' ' + s.active : '')}>
                  {ticket.reply ? 'پاسخ داده شد' : 'در انتظار پاسخ'}
                </span>
              </div>
              <div dir="auto">{ticket.message}</div>
              {ticket.reply && (
                <div className={s.reply}>
                  <strong className={s.row}>
                    <Headset size={18} /> پاسخ میرای
                  </strong>
                  <div dir="auto">{ticket.reply}</div>
                </div>
              )}
            </article>
          ))}
        </section>
      </div>
    </div>
  )
}
