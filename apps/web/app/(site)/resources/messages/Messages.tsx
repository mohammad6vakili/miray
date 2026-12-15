'use client'

import { Input } from '@/components/Inputs'
import { useEffect, useRef, useState } from 'react'
import { Bell, CalendarClock, CalendarPlus, Check, Copy, HeartHandshake } from 'lucide-react'
import common from '../Resource.module.css'
import s from './Messages.module.css'

const topics = [
  {
    label: 'یادآوری نوبت',
    icon: Bell,
    field: 'زمان نوبت',
    formal: (when: string) =>
      `نوبت شما${when ? ' برای ' + when : ''} را یادآوری می‌کنیم. لطفاً برای تأیید حضور یا تغییر زمان به همین پیام پاسخ دهید.`,
    friendly: (when: string) =>
      `${when ? when + ' منتظرتون هستیم.' : 'زمان نوبتتون نزدیکه.'} اگر برنامه‌تون تغییر کرده، لطفاً بهمون خبر بدید تا وقت دیگه‌ای هماهنگ کنیم.`,
  },
  {
    label: 'تغییر زمان',
    icon: CalendarClock,
    field: 'زمان پیشنهادی',
    formal: (when: string) =>
      `با عرض پوزش، لازم است زمان نوبت شما را تغییر دهیم. ${when ? 'آیا ' + when + ' برای شما مناسب است؟' : 'لطفاً زمان مناسب خود را برای هماهنگی دوباره بفرمایید.'}`,
    friendly: (when: string) =>
      `ببخشید که باید نوبتتون رو جابه‌جا کنیم. ${when ? when + ' براتون مناسبه؟' : 'چه زمانی براتون بهتره؟'} با هم یه وقت تازه پیدا می‌کنیم.`,
  },
  {
    label: 'اعلام وقت خالی',
    icon: CalendarPlus,
    field: 'زمان آزاد',
    formal: (when: string) =>
      `طبق درخواستتان، یک نوبت${when ? ' برای ' + when : ''} آزاد شده است. اگر مایل به رزرو هستید، لطفاً به این پیام پاسخ دهید تا نوبت را هماهنگ کنیم.`,
    friendly: (when: string) =>
      `خواسته بودید اگه وقتی خالی شد خبرتون کنیم. یه نوبت${when ? ' برای ' + when : ''} آزاد شده. دوست دارید براتون هماهنگ کنیم؟`,
  },
  {
    label: 'پیگیری رضایت',
    icon: HeartHandshake,
    field: '',
    formal: () =>
      'از اینکه ما را انتخاب کردید سپاسگزاریم. از نتیجهٔ کار راضی بودید؟ خوشحال می‌شویم نظر یا پیشنهادتان را در پاسخ به این پیام بنویسید.',
    friendly: () =>
      'خوشحالیم که مهمونمون بودید. از نتیجهٔ کار راضی هستید؟ دوست داریم بدونیم دفعهٔ بعد چطور می‌تونیم تجربهٔ بهتری براتون بسازیم.',
  },
]

function Message({ tone, text }: { tone: string; text: string }) {
  const paragraph = useRef<HTMLParagraphElement>(null)
  const [feedback, setFeedback] = useState<'copied' | 'manual'>()
  useEffect(() => {
    if (feedback !== 'copied') return
    const id = window.setTimeout(() => setFeedback(undefined), 2500)
    return () => window.clearTimeout(id)
  }, [feedback])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setFeedback('copied')
    } catch {
      const field = paragraph.current
      if (field) {
        field.focus()
        const range = document.createRange()
        range.selectNodeContents(field)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
      }
      setFeedback('manual')
    }
  }

  return (
    <article className={s.card}>
      <h2>{tone}</h2>
      <p tabIndex={-1} ref={paragraph}>
        {text}
      </p>
      <div className={s.actions}>
        <button type="button" className="btn small outline" onClick={copy} aria-label={'کپی متن ' + tone}>
          {feedback === 'copied' ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
          <span role="status">{feedback === 'copied' ? 'کپی شد' : 'کپی متن'}</span>
        </button>
        {feedback === 'manual' && (
          <small role="status">کپی خودکار ممکن نیست. متن بالا را از منوی دستگاه کپی کنید.</small>
        )}
      </div>
    </article>
  )
}

export function Messages() {
  const [selected, setSelected] = useState(0)
  const [salon, setSalon] = useState('')
  const [client, setClient] = useState('')
  const [times, setTimes] = useState<Record<number, string>>({})
  const topic = topics[selected]
  const when = times[selected] || ''
  const greeting = client.trim() ? 'سلام ' + client.trim() : 'سلام'
  const signature = salon.trim() ? '\n' + salon.trim() : ''
  const formal =
    greeting + (client.trim() ? ' عزیز' : '') + '، وقت بخیر.\n' + topic.formal(when.trim()) + signature
  const friendly = greeting + (client.trim() ? ' جان' : '') + '،\n' + topic.friendly(when.trim()) + signature

  return (
    <div className={common.panel}>
      <div className={s.topics} role="group" aria-label="موضوع پیام">
        {topics.map(({ label, icon: Icon }, i) => (
          <button type="button" key={label} aria-pressed={i === selected} onClick={() => setSelected(i)}>
            <Icon size={20} aria-hidden />
            {label}
          </button>
        ))}
      </div>
      <div className={s.fields}>
        <label>
          نام سالن
          <Input
            autoComplete="off"
            maxLength={70}
            value={salon}
            placeholder="مثلاً سالن زیبایی یاس"
            onChange={(e) => setSalon(e.target.value)}
          />
        </label>
        <label>
          نام مشتری
          <Input
            autoComplete="off"
            maxLength={40}
            value={client}
            placeholder="مثلاً سارا"
            onChange={(e) => setClient(e.target.value)}
          />
        </label>
        {topic.field && (
          <label>
            {topic.field}
            <Input
              autoComplete="off"
              maxLength={70}
              value={when}
              placeholder="مثلاً سه‌شنبه ساعت ۱۱"
              onChange={(e) => setTimes({ ...times, [selected]: e.target.value })}
            />
          </label>
        )}
      </div>
      <p className={s.hint}>تکمیل این قسمت‌ها اختیاری است. هر دو متن با نوشته‌های شما تغییر می‌کنند.</p>
      <div className={s.previews}>
        <Message key={formal} tone="رسمی" text={formal} />
        <Message key={friendly} tone="صمیمی" text={friendly} />
      </div>
    </div>
  )
}
