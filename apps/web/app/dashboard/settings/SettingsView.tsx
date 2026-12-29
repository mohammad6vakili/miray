'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AtSign, Globe2, MapPin, Phone, PencilLine, RefreshCw, Send, MessageCircle } from 'lucide-react'
import { api, ApiError, branchCapacity, formatBranchAddress, type Salon, type SalonSettings } from '@/lib/api'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import { ContactEditor } from '../ContactEditor'
import { Dialog, handleFailure, Notice, PageTitle, useDashboard, usePeriodEnd } from '../shared'
import { BranchConfirm, Branches, BranchOptions, CapacityDialog, type BranchAction } from './Branches'
import { BranchExceptions } from './Exceptions'
import { Preferences, PreferenceLinks, type PreferenceGroup } from './Preferences'
import { LocationEditor } from './LocationEditor'
import { HoursEditor } from './HoursEditor'
import { Gallery, GalleryLink } from './Gallery'
import { Logo, ProfileEditor } from './ProfileEditor'
import s from '../dashboard.module.css'
import c from './Settings.module.css'
import p from './Preferences.module.css'
import { persianDigits } from '@/lib/numbers'

type View = 'salon' | 'branches'
type Action = BranchAction | { type: 'profile' | 'gallery' | PreferenceGroup }
type Request = { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: unknown; message: string }

function SettingsDialog({
  action,
  settings,
  busy,
  show,
  close,
  submit,
}: {
  action: Action
  settings: SalonSettings
  busy: boolean
  show: (action: Action) => void
  close: () => void
  submit: (request: Request) => Promise<boolean>
}) {
  const { salon, branches } = settings
  const path = 'branch' in action ? '/branches/' + action.branch.id : '/branches'
  switch (action.type) {
    case 'gallery':
      return (
        <Gallery
          photos={settings.gallery}
          busy={busy}
          close={close}
          save={(image, remove) =>
            submit({
              path: '/settings/photos',
              method: remove ? 'DELETE' : 'POST',
              body: { image },
              message: remove ? 'عکس سالن حذف شد.' : 'عکس به تصاویر سالن اضافه شد.',
            })
          }
        />
      )
    case 'profile':
      return (
        <ProfileEditor
          settings={settings}
          busy={busy}
          close={close}
          save={(body) =>
            submit({ path: '/settings', method: 'PATCH', body, message: 'مشخصات سالن ذخیره شد.' })
          }
        />
      )
    case 'limit':
      return <CapacityDialog settings={settings} reason={action.reason} close={close} />
    case 'options': {
      const capacity = branchCapacity(salon)
      return (
        <BranchOptions
          branch={action.branch}
          full={capacity !== null && branches.filter((b) => b.enabled).length >= capacity}
          show={show}
          close={close}
        />
      )
    }
    case 'edit':
    case 'create': {
      const editing = action.type === 'edit'
      return (
        <ContactEditor
          branch={editing ? action.branch : undefined}
          branches={branches}
          busy={busy}
          close={close}
          save={(body) =>
            submit({
              path,
              method: editing ? 'PATCH' : 'POST',
              body,
              message: editing ? 'اطلاعات شعبه ذخیره شد.' : 'شعبهٔ جدید ثبت شد.',
            })
          }
        />
      )
    }
    case 'booking':
    case 'reminders':
      return (
        <Preferences
          group={action.type}
          value={settings.preferences}
          busy={busy}
          close={close}
          save={(preferences, previousPreferences) =>
            submit({
              path: '/settings',
              method: 'PATCH',
              body: { preferences, previousPreferences },
              message: 'تنظیمات نوبت‌ها ذخیره شد.',
            })
          }
        />
      )
    case 'exceptions':
      return (
        <Dialog title={'تعطیلی و ساعت ویژهٔ ' + action.branch.name} close={close} busy={busy}>
          <BranchExceptions
            branch={action.branch}
            busy={busy}
            close={close}
            save={(exceptions) =>
              submit({
                path,
                method: 'PATCH',
                body: { exceptions, exceptionsVersion: action.branch.exceptionsVersion },
                message: 'برنامهٔ ویژهٔ شعبه ذخیره شد.',
              })
            }
          />
        </Dialog>
      )
    case 'location':
      return (
        <LocationEditor
          branch={action.branch}
          busy={busy}
          close={close}
          save={(location) =>
            submit({
              path,
              method: 'PATCH',
              body: { location },
              message: location ? 'موقعیت شعبه ذخیره شد.' : 'موقعیت شعبه حذف شد.',
            })
          }
        />
      )
    case 'hours':
      return (
        <Dialog title={'ساعت کاری ' + action.branch.name} close={close} busy={busy}>
          <HoursEditor
            hours={action.branch.hours}
            busy={busy}
            close={close}
            save={(hours) =>
              submit({
                path,
                method: 'PATCH',
                body: { hours },
                message: hours ? 'ساعت کاری ذخیره شد.' : 'ساعت کاری حذف شد.',
              })
            }
          />
        </Dialog>
      )
    default: {
      const type = action.type
      const changes = {
        primary: { body: { primary: true }, message: 'شعبهٔ اصلی تغییر کرد.' },
        enable: { body: { enabled: true }, message: 'شعبه فعال شد.' },
        disable: { body: { enabled: false }, message: 'شعبه غیرفعال شد.' },
        delete: { message: 'شعبه حذف شد.' },
      }
      return (
        <BranchConfirm
          action={type}
          branch={action.branch}
          replacement={
            (type === 'delete' || type === 'disable') && action.branch.active
              ? branches.find((b) => b.enabled && !b.active)
              : undefined
          }
          busy={busy}
          close={close}
          submit={() => submit({ path, method: type === 'delete' ? 'DELETE' : 'PATCH', ...changes[type] })}
        />
      )
    }
  }
}

function SalonIdentity({ salon, logo }: { salon: Salon; logo: string | null }) {
  return (
    <div className={c.identity}>
      <Logo logo={logo} />
      <div>
        <h2>{salon.name}</h2>
        <Link href="/dashboard/domain">
          <Globe2 size={15} />
          <bdi dir="ltr">{salon.slug}.getmiray.ir</bdi>
        </Link>
      </div>
    </div>
  )
}

function SettingsSkeleton({ salon, view }: { salon: Salon; view: View }) {
  const readOnly = salon.suspended
  return (
    <SkeletonGroup label={view === 'salon' ? 'در حال دریافت اطلاعات سالن' : 'در حال دریافت شعبه‌ها'}>
      {view === 'salon' ? (
        <div className={c.layout}>
          <section className={s.panel + ' ' + c.profile}>
            <SalonIdentity salon={salon} logo={salon.logo ?? null} />
            {!readOnly && (
              <>
                <div className={c.galleryPlaceholder}>
                  <Skeleton width={92} height={14} />
                </div>
                <div className={c.editPlaceholder}>
                  <Skeleton height="var(--control-height)" radius="var(--control-radius)" />
                </div>
              </>
            )}
          </section>
          <div className={c.summary}>
            <section className={s.panel + ' ' + c.mainBranch}>
              <h2>راه ارتباطی شعبهٔ اصلی</h2>
              <div className={c.facts}>
                <Skeleton width="36%" />
                <Skeleton width="55%" />
              </div>
            </section>
            <section className={s.panel + ' ' + p.panel}>
              <h2>تنظیمات نوبت‌ها</h2>
              {['70%', '52%'].map((width) => (
                <div key={width} className={p.link}>
                  <Skeleton width={36} height={36} radius={11} />
                  <div className={s.grow}>
                    <div>
                      <Skeleton width="46%" />
                    </div>
                    <Skeleton width={width} height={11} />
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      ) : (
        <section className={c.branches}>
          <div className={c.row}>
            <div className={c.capacity}>
              <h2>شعبه‌ها</h2>
              <span>
                <Skeleton width={64} height={12} />
              </span>
            </div>
            {!readOnly && (
              <Skeleton width={126} height="var(--control-height)" radius="var(--control-radius)" />
            )}
          </div>
          <div className={c.branchList}>
            <div className={s.panel + ' ' + c.branch}>
              <div className={c.row}>
                <div className={c.name}>
                  <Skeleton width={108} height={17} />
                  <Skeleton width={56} height={23} radius={8} />
                </div>
              </div>
              <div className={c.facts}>
                {['62%', '32%', '44%'].map((width) => (
                  <div key={width} className={c.factPlaceholder}>
                    <Skeleton width={16} height={16} />
                    <Skeleton width={width} />
                  </div>
                ))}
              </div>
              {!readOnly && (
                <div className={c.actions}>
                  {Array.from({ length: 4 }, (_, i) => (
                    <div className={c.actionPlaceholder} key={i}>
                      <Skeleton width="68%" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </SkeletonGroup>
  )
}

function Settings({ salon, view }: { salon: Salon; view: View }) {
  const { saveSalon } = useDashboard()
  const [settings, setSettings] = useState<SalonSettings>()
  const [action, setAction] = useState<Action | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const reading = useRef<AbortController | null>(null)
  const writing = useRef<AbortController | null>(null)
  const root = '/salons/' + salon.id

  const load = useCallback(async () => {
    if (writing.current) return
    reading.current?.abort()
    const request = new AbortController()
    reading.current = request
    setFailed(false)
    try {
      const data = await api<SalonSettings>(root + '/settings', 'GET', undefined, request.signal)
      if (!request.signal.aborted) setSettings(data)
    } catch (error) {
      if (request.signal.aborted) return
      setFailed(true)
      handleFailure(error)
    }
  }, [root])

  useEffect(() => {
    void load()
    return () => reading.current?.abort()
  }, [load, salon.billingRevision, salon.suspended])
  usePeriodEnd(salon.expiresAt, load)
  useEffect(
    () => () => {
      writing.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (action) return
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [action, load])
  useEffect(() => {
    if (!message) return
    const id = window.setTimeout(() => setMessage(''), 3200)
    return () => window.clearTimeout(id)
  }, [message])

  async function submit({ path, method, body, message }: Request) {
    if (writing.current || salon.suspended) return false
    reading.current?.abort()
    const request = new AbortController()
    writing.current = request
    setBusy(true)
    try {
      const next = await api<SalonSettings>(root + path, method, body, request.signal)
      if (request.signal.aborted) return false
      setSettings(next)
      saveSalon({ ...next.salon, logo: next.logo })
      setAction(null)
      setMessage(message)
      setFailed(false)
      return true
    } catch (error) {
      if (request.signal.aborted) return false
      handleFailure(error)
      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
        writing.current = null
        const retry =
          action?.type === 'create' ||
          action?.type === 'edit' ||
          (action?.type === 'gallery' && method === 'POST')
        if (error.status !== 409 || !retry) setAction(null)
        void load()
      }
      return false
    } finally {
      writing.current = null
      setBusy(false)
    }
  }
  function show(next: Action) {
    setMessage('')
    setAction(next)
  }
  const readOnly = salon.suspended || settings?.salon.suspended
  const main = settings?.branches.find((branch) => branch.primary)
  const title = view === 'salon' ? 'اطلاعات سالن' : 'شعبه‌ها'
  return (
    <>
      <PageTitle
        title={title}
        description={
          view === 'salon' ? 'مشخصات، تصاویر و راه‌های ارتباطی سالن' : 'نشانی، ساعت کاری و وضعیت هر شعبه'
        }
      />
      {failed && (
        <Notice kind="error">
          {view === 'salon' ? 'اطلاعات سالن به‌روز نشد.' : 'اطلاعات شعبه‌ها به‌روز نشد.'}{' '}
          <button className={s.textAction} onClick={load}>
            <RefreshCw size={16} />
            تلاش دوباره
          </button>
        </Notice>
      )}
      {!settings ? (
        !failed && <SettingsSkeleton salon={salon} view={view} />
      ) : (
        <>
          {message && (
            <div className={c.saved}>
              <Notice kind="success">{message}</Notice>
            </div>
          )}
          {view === 'salon' ? (
            <div className={c.layout}>
              <section className={s.panel + ' ' + c.profile} aria-label="مشخصات سالن">
                <SalonIdentity salon={settings.salon} logo={settings.logo} />
                {settings.description && <p>{settings.description}</p>}
                {(settings.instagram || settings.telegram || settings.whatsapp) && (
                  <div className={c.channels}>
                    {settings.instagram && (
                      <a
                        href={'https://www.instagram.com/' + settings.instagram + '/'}
                        title={'@' + settings.instagram}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <AtSign size={15} />
                        اینستاگرام
                      </a>
                    )}
                    {settings.telegram && (
                      <a
                        href={'https://t.me/' + settings.telegram}
                        title={'@' + settings.telegram}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Send size={15} />
                        تلگرام
                      </a>
                    )}
                    {settings.whatsapp && (
                      <a
                        href={'https://wa.me/98' + settings.whatsapp.slice(1)}
                        title={settings.whatsapp}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle size={15} />
                        واتساپ
                      </a>
                    )}
                  </div>
                )}
                <GalleryLink
                  photos={settings.gallery}
                  readOnly={!!readOnly}
                  open={() => show({ type: 'gallery' })}
                />
                {!readOnly && (
                  <button className={s.secondary} onClick={() => show({ type: 'profile' })}>
                    <PencilLine size={16} />
                    ویرایش مشخصات سالن
                  </button>
                )}
              </section>
              <div className={c.summary}>
                {main && (
                  <section className={s.panel + ' ' + c.mainBranch}>
                    <h2>راه ارتباطی شعبهٔ اصلی</h2>
                    <div className={c.facts}>
                      {main.phone && (
                        <div>
                          <Phone aria-hidden="true" />
                          <a href={'tel:' + main.phone}>
                            <bdi dir="ltr">{persianDigits(main.phone)}</bdi>
                          </a>
                        </div>
                      )}
                      <div>
                        <MapPin aria-hidden="true" />
                        <span>{formatBranchAddress(main) || 'نشانی ثبت نشده'}</span>
                      </div>
                    </div>
                    <Link className={s.textAction} href="/dashboard/branches">
                      مدیریت شعبه‌ها
                    </Link>
                  </section>
                )}
                <PreferenceLinks
                  value={settings.preferences}
                  readOnly={!!readOnly}
                  open={(type) => show({ type })}
                />
              </div>
            </div>
          ) : (
            <Branches settings={settings} show={show} />
          )}
          {action && !readOnly && (
            <SettingsDialog
              settings={settings}
              busy={busy}
              action={action}
              show={show}
              close={() => setAction(null)}
              submit={submit}
            />
          )}
        </>
      )}
    </>
  )
}

export function SettingsView({ view }: { view: View }) {
  const { salon } = useDashboard()
  return salon ? <Settings key={salon.id + view} salon={salon} view={view} /> : null
}
