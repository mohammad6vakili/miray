'use client'

import { useEffect, useState } from 'react'
import { Check, CircleCheckBig, Printer, RotateCcw, Undo2 } from 'lucide-react'
import { PhotoThumb } from '@/components/PhotoThumb'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { formatNumber } from '@/lib/api'
import common from '../Resource.module.css'
import s from './Checklist.module.css'

const stages = [
  {
    title: 'شروع روز',
    photo: 'morning',
    tasks: [
      'نوبت‌های امروز را با ساعت حضور تیم تطبیق دهید.',
      'خدمات هر مشتری و زمان لازم برای آن را مرور کنید.',
      'آماده‌بودن میزها، ابزار و حوله‌ها را بررسی کنید.',
      'موجودی مواد لازم برای خدمات امروز را چک کنید.',
    ],
  },
  {
    title: 'در طول روز',
    photo: 'daytime',
    tasks: [
      'تغییر نوبت‌ها را به مشتری و همکار مربوطه اطلاع دهید.',
      'درخواست‌های نوبت و تماس‌های بی‌پاسخ را پیگیری کنید.',
      'پرداخت و مانده‌حساب هر مشتری را ثبت کنید.',
      'نکات مهم هر نوبت را به همکار شیفت بعد تحویل دهید.',
    ],
  },
  {
    title: 'پایان روز',
    photo: 'evening',
    tasks: [
      'مبلغ دریافتی را با مجموع پرداخت‌های ثبت‌شده مقایسه کنید.',
      'فهرست خرید مواد مصرفی را به‌روز کنید.',
      'برای مشتریان فردا یادآوری نوبت بفرستید.',
      'ساعت اولین نوبت فردا را با تیم هماهنگ کنید.',
    ],
  },
]

const storageKey = 'miray:daily-checklist:v1'
const tasks = stages.flatMap((stage) => stage.tasks)

export function Checklist() {
  const [checked, setChecked] = useState<string[]>([])
  const [resetting, setResetting] = useState(false)
  const [previous, setPrevious] = useState<string[]>([])
  const [persistent, setPersistent] = useState<boolean>()

  useEffect(() => {
    try {
      const values: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]')
      if (Array.isArray(values)) setChecked(tasks.filter((task) => values.includes(task)))
      setPersistent(true)
    } catch {
      setPersistent(false)
    }
  }, [])

  function save(next: string[], undo: string[] = []) {
    setChecked(next)
    setPrevious(undo)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setPersistent(true)
    } catch {
      setPersistent(false)
    }
  }
  function toggle(task: string) {
    save(checked.includes(task) ? checked.filter((item) => item !== task) : [...checked, task])
  }

  return (
    <div className={common.panel}>
      <div className={s.toolbar}>
        <div className={s.progress}>
          <div role="status">
            {checked.length === tasks.length ? (
              <strong>
                <CircleCheckBig size={18} aria-hidden /> همهٔ کارها انجام شد
              </strong>
            ) : (
              <b>
                {formatNumber(checked.length)} از {formatNumber(tasks.length)} کار انجام شده
              </b>
            )}
            <span>{formatNumber(Math.round((100 * checked.length) / tasks.length))}٪</span>
          </div>
          <div className={s.track} aria-hidden>
            <div style={{ width: (checked.length / tasks.length) * 100 + '%' }} />
          </div>
        </div>
        <div className={s.actions}>
          <button
            type="button"
            className={s.reset}
            disabled={!checked.length && !previous.length}
            onClick={() => (previous.length ? save(previous) : setResetting(true))}
          >
            {previous.length ? (
              <>
                <Undo2 size={17} aria-hidden /> بازگردانی
              </>
            ) : (
              <>
                <RotateCcw size={17} aria-hidden /> شروع روز جدید
              </>
            )}
          </button>
          <button type="button" className="btn small" onClick={() => window.print()}>
            <Printer size={18} aria-hidden /> چاپ فهرست
          </button>
        </div>
      </div>
      {resetting && (
        <ConfirmDialog
          title="شروع روز جدید"
          description={
            <>علامت {formatNumber(checked.length)} کار انجام‌شده پاک می‌شود. فهرست کارها باقی می‌ماند.</>
          }
          icon={RotateCcw}
          confirmLabel="پاک کردن علامت‌ها"
          danger
          onCancel={() => setResetting(false)}
          onConfirm={() => {
            save([], checked)
            setResetting(false)
          }}
        />
      )}
      <div className={s.stages}>
        {stages.map(({ title, photo, tasks: items }) => (
          <section className={s.stage} key={title}>
            <h2>
              <PhotoThumb name={photo} />
              {title}
            </h2>
            {items.map((task) => (
              <label key={task}>
                <input type="checkbox" checked={checked.includes(task)} onChange={() => toggle(task)} />
                <span className={s.tick} aria-hidden>
                  <Check size={16} strokeWidth={2.7} />
                </span>
                <span>{task}</span>
              </label>
            ))}
          </section>
        ))}
      </div>
      <p className={s.note} role="status">
        {persistent === false
          ? 'مرورگر اجازهٔ ذخیره نمی‌دهد. با بستن صفحه ممکن است علامت‌ها پاک شوند.'
          : persistent
            ? 'علامت‌ها فقط در همین مرورگر می‌مانند. با «شروع روز جدید» می‌توانید همه را پاک کنید.'
            : ''}
      </p>
    </div>
  )
}
