'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FileSpreadsheet, Plus, UsersRound } from 'lucide-react'
import { Skeleton } from '@/components/Skeleton'
import { downloadExcel, hasFeature, plans, type Salon, type StaffMember } from '@/lib/api'
import { Dialog, fa, handleFailure, Notice, PageTitle, useDashboard } from '../shared'
import { Roster, RosterSkeleton } from './Roster'
import { StaffEditor } from './StaffEditor'
import { StaffDetails, type StaffAction } from './StaffDetails'
import { useStaff, useToday, type StaffChanges } from './useStaff'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

type Action = { type: StaffAction; member?: StaffMember; ownProfile?: boolean }
function Staff({ salon }: { salon: Salon }) {
  const { user, refresh } = useDashboard()
  const { roster, save, reload, busy, error, path } = useStaff(salon)
  const [dialog, setDialog] = useState<Action>()
  const [message, setMessage] = useState('')
  const [exporting, setExporting] = useState(false)
  const today = useToday()
  const owner = !salon.staff
  const loading = !roster && !error
  const editable = owner && hasFeature(salon, 'staff') && roster?.providerLimit !== 0
  const members = roster?.members ?? []
  const enabled = members.filter((m) => m.enabled && m.kind === 'provider').length
  const limit = roster?.providerLimit
  const future = plans.find((p) => p.id === salon.scheduled?.plan)?.providers
  const member = dialog?.member
  const current = members.find((m) => m.id === member?.id)
  const changed =
    !!member && (current?.version !== member.version || current?.canSchedule !== member.canSchedule)
  const close = () => setDialog(undefined)
  const show = (type: StaffAction, person = current) => {
    setMessage('')
    setDialog({ type, member: person })
  }
  const backToMember = { label: 'بازگشت به پروندهٔ همکار', onClick: () => show('details') }
  const add = () => {
    setMessage('')
    setDialog({ type: 'profile' })
  }
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(() => setMessage(''), 3500)
    return () => window.clearTimeout(id)
  }, [message])
  async function submit(body: StaffChanges) {
    const result = await save(member, body)
    if (!result) return
    if (dialog?.ownProfile || member?.phone === user.phone) void refresh().catch(handleFailure)
    const next = result.members.find((m) => (member ? m.id === member.id : m.phone === body.phone))
    if (next && (body.invited || !member)) {
      show(body.invited ? 'share' : 'details', next)
      return
    }
    close()
    setMessage(
      body.invited === false
        ? 'دسترسی ورود لغو شد.'
        : body.enabled === false
          ? 'همکار غیرفعال شد.'
          : body.enabled
            ? 'همکار دوباره فعال شد.'
            : 'تغییرات ذخیره شد.',
    )
  }
  async function exportRoster() {
    if (exporting) return
    setExporting(true)
    try {
      await downloadExcel(path + '/export')
    } catch (reason) {
      handleFailure(reason)
    } finally {
      setExporting(false)
    }
  }
  const addButton = (
    <button type="button" className={s.primary} onClick={add}>
      <Plus size={18} />
      افزودن همکار
    </button>
  )
  return (
    <div className={c.staff}>
      <PageTitle
        title="کارکنان"
        description={
          !owner ? (
            'برنامهٔ همکاران شعبه‌های شما'
          ) : loading ? (
            <Skeleton width="14em" />
          ) : !members.length ? undefined : editable ? (
            limit == null ? (
              fa(enabled) + ' خدمت‌دهنده · ظرفیت نامحدود'
            ) : (
              'ظرفیت خدمت‌دهندگان · ' + fa(enabled) + ' از ' + fa(limit) + ' نفر'
            )
          ) : (
            fa(members.length) + ' همکار'
          )
        }
      >
        {loading && owner && (
          <div className={s.actions + ' ' + c.pendingActions}>
            <Skeleton height="var(--control-height)" radius="var(--control-radius)" />
            {editable && <Skeleton height="var(--control-height)" radius="var(--control-radius)" />}
          </div>
        )}
        {editable &&
          !members.some((person) => person.phone === user.phone) &&
          (limit == null || enabled < limit) && (
            <button
              className={s.secondary}
              type="button"
              onClick={() => setDialog({ type: 'profile', ownProfile: true })}
            >
              <Plus size={17} /> ثبت خودم به‌عنوان خدمت‌دهنده
            </button>
          )}
        {roster && owner && members.length > 0 && (
          <div className={s.actions}>
            <button
              type="button"
              className={s.secondary}
              onClick={exportRoster}
              disabled={exporting}
              aria-label="خروجی اکسل همهٔ کارکنان"
              title="خروجی اکسل همهٔ کارکنان"
            >
              <FileSpreadsheet size={17} />
              <span>خروجی اکسل</span>
            </button>
            {editable && addButton}
          </div>
        )}
      </PageTitle>
      <div className={s.stack}>
        {error && (
          <Notice kind="error">
            دریافت اطلاعات کارکنان انجام نشد.{' '}
            <button className={s.textAction} onClick={reload}>
              تلاش دوباره
            </button>
          </Notice>
        )}
        {message && <Notice kind="success">{message}</Notice>}
        {!roster ? (
          !error && <RosterSkeleton owner={owner} />
        ) : (
          <>
            {!editable && owner && members.length > 0 && (
              <Notice>
                دسترسی همکاران متوقف است. برای ادامهٔ مدیریت تیم،{' '}
                <Link href="/dashboard/subscription">اشتراک سالن را فعال کنید.</Link>
              </Notice>
            )}
            {editable && limit != null && enabled >= limit && (
              <Notice>
                {enabled > limit
                  ? 'ظرفیت پلن فعلی ' +
                    fa(limit) +
                    ' نفر است. اطلاعات بقیه حفظ شده و با آزاد شدن ظرفیت، به ترتیب ثبت فعال می‌شوند.'
                  : 'ظرفیت خدمت‌دهنده‌ها تکمیل است. همچنان می‌توانید کارمند اضافه کنید.'}{' '}
                <Link href="/dashboard/subscription">بررسی پلن‌ها</Link>
              </Notice>
            )}
            {editable && future != null && enabled > future && (
              <Notice>
                در دورهٔ بعد، تنها {fa(future)} خدمت‌دهنده به ترتیب ثبت فعال می‌مانند. اطلاعات بقیه حفظ می‌شود.
              </Notice>
            )}
            {members.length ? (
              <Roster roster={roster} owner={owner} today={today} open={(m) => show('details', m)} />
            ) : (
              owner && (
                <section className={c.empty}>
                  <div>
                    <span className={s.icon + ' ' + s.rose}>
                      <UsersRound size={20} />
                    </span>
                    <h2>اولین همکار را اضافه کنید</h2>
                    <p>
                      برای هر همکار شعبه و شیفت کاری را مشخص کنید. هر وقت آماده بودید، با شماره موبایلش او را
                      به پنل دعوت کنید.
                    </p>
                    {editable
                      ? addButton
                      : !salon.suspended && (
                          <Link className={s.primary} href="/dashboard/subscription">
                            فعال‌سازی اشتراک
                          </Link>
                        )}
                  </div>
                  <img src="/photos/staff.webp" width={750} height={500} alt="" />
                </section>
              )
            )}
            {dialog &&
              (changed ? (
                <NoticeDialog close={close} />
              ) : dialog.type === 'profile' || dialog.type === 'hours' || dialog.type === 'exceptions' ? (
                <StaffEditor
                  back={member ? backToMember : undefined}
                  mode={dialog.type}
                  ownProfile={dialog.ownProfile}
                  member={member}
                  roster={roster}
                  busy={busy}
                  save={submit}
                  close={close}
                />
              ) : (
                current && (
                  <StaffDetails
                    back={backToMember}
                    action={dialog.type}
                    member={current}
                    salon={salon}
                    roster={roster}
                    today={today}
                    busy={busy}
                    editable={editable}
                    show={show}
                    close={close}
                    save={submit}
                  />
                )
              ))}
          </>
        )}
      </div>
    </div>
  )
}

function NoticeDialog({ close }: { close: () => void }) {
  return (
    <Dialog title="پرونده تغییر کرده است" close={close}>
      <div className={s.stack}>
        <p>برای جلوگیری از بازنویسی تغییرات دیگران، پروندهٔ تازه را دوباره بررسی کنید.</p>
        <button className={s.primary} onClick={close}>
          بازگشت به فهرست
        </button>
      </div>
    </Dialog>
  )
}

export default function StaffPage() {
  const { salon } = useDashboard()
  return salon ? <Staff key={salon.id} salon={salon} /> : null
}
