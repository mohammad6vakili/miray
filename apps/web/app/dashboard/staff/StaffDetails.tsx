import type { BackAction } from '@/components/BackLink'
import { useRef, useState } from 'react'
import {
  CalendarDays,
  CalendarOff,
  Check,
  ChevronLeft,
  Clock3,
  Copy,
  MapPin,
  MessageSquareText,
  PencilLine,
  Power,
  Share2,
  ShieldCheck,
  UserRoundPlus,
  UserRoundMinus,
  type LucideIcon,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import {
  persianDigits,
  staffKindLabels,
  staffRoleLabels,
  type Salon,
  type StaffMember,
  type StaffRoster,
} from '@/lib/api'
import { Avatar } from '../account/Avatar'
import { Dialog, Notice } from '../shared'
import { Schedule } from './Schedule'
import s from '../dashboard.module.css'
import c from './Staff.module.css'

export type StaffAction =
  | 'profile'
  | 'hours'
  | 'exceptions'
  | 'details'
  | 'week'
  | 'invite'
  | 'revoke'
  | 'enable'
  | 'disable'
  | 'share'

type Props = {
  salon: Salon
  roster: StaffRoster
  member: StaffMember
  busy: boolean
  editable: boolean
  today: string
  action: StaffAction
  back: BackAction
  show: (action: StaffAction) => void
  close: () => void
  save: (body: Partial<StaffMember>) => Promise<void>
}

export function accessLabel(member: StaffMember) {
  if (!member.active) return member.enabled ? 'متوقف' : 'غیرفعال'
  if (!member.invited) return 'بدون دسترسی'
  return member.joined ? 'وارد شده' : 'دعوت شده'
}

function InviteText({ salon, member, close, back }: Pick<Props, 'salon' | 'member' | 'close' | 'back'>) {
  const box = useRef<HTMLParagraphElement>(null)
  const [copied, setCopied] = useState<'done' | 'manual'>()
  const local = /^(.*\.)?localhost$|^127\.0\.0\.1$/.test(location.hostname)
  const url = local
    ? location.protocol + '//' + salon.slug + '.localhost' + (location.port ? ':' + location.port : '')
    : 'https://' + salon.slug + '.getmiray.ir'
  const text =
    'سلام ' +
    member.name +
    '، به تیم «' +
    salon.name +
    '» دعوت شده‌اید. با شماره موبایلی که به سالن داده‌اید از این لینک وارد شوید و برنامهٔ کاری خود را ببینید.\n' +
    url +
    '/login?invite=staff'

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied('done')
    } catch {
      if (box.current) window.getSelection()?.selectAllChildren(box.current)
      setCopied('manual')
    }
  }

  return (
    <Dialog title="ارسال دعوت‌نامه" close={close} back={back}>
      <div className={s.stack}>
        <p>
          دسترسی برای <bdi dir="ltr">{persianDigits(member.phone)}</bdi> فعال است. این متن را برای همکارتان
          بفرستید.
        </p>
        <p className={c.invitation} ref={box}>
          {text}
        </p>
        <div className={s.actions}>
          <button type="button" className={s.primary + ' ' + s.grow} onClick={copy}>
            {copied === 'done' ? <Check size={17} /> : <Copy size={17} />}
            {copied === 'done' ? 'کپی شد' : 'کپی متن دعوت'}
          </button>
          {typeof navigator.share === 'function' && (
            <button
              type="button"
              className={s.secondary}
              onClick={async () => {
                try {
                  await navigator.share({ text })
                } catch (error) {
                  if (!(error instanceof Error && error.name === 'AbortError')) void copy()
                }
              }}
            >
              <Share2 size={16} />
              اشتراک‌گذاری
            </button>
          )}
        </div>
        {copied === 'manual' && <Notice>متن دعوت را انتخاب و کپی کنید.</Notice>}
        <a className={s.textAction} href={'sms:' + member.phone + '?body=' + encodeURIComponent(text)}>
          <MessageSquareText size={17} /> باز کردن پیامک گوشی
        </a>
      </div>
    </Dialog>
  )
}

export function StaffDetails({
  salon,
  roster,
  member,
  busy,
  editable,
  today,
  action,
  back,
  show,
  close,
  save,
}: Props) {
  const owner = !salon.staff
  const assigned = roster.branches.filter((b) => member.branchIds.includes(b.id))
  const hasBranch = assigned.some((b) => b.active)
  const full =
    member.kind === 'provider' &&
    roster.providerLimit != null &&
    roster.members.filter((person) => person.enabled && person.kind === 'provider').length >=
      roster.providerLimit
  if (action === 'share') return <InviteText back={back} salon={salon} member={member} close={close} />
  if (action === 'week')
    return (
      <Dialog title={'برنامهٔ ' + member.name} close={close} back={back}>
        <Schedule member={member} branches={assigned} today={today} />
      </Dialog>
    )
  if (action === 'invite' || action === 'revoke' || action === 'enable' || action === 'disable') {
    const confirm = {
      invite: {
        title: 'دسترسی به پنل فعال شود؟',
        label: 'فعال‌سازی و دریافت متن دعوت',
        icon: UserRoundPlus,
        body: { invited: true },
        text: (
          <>
            «{member.name}» با شمارهٔ <bdi dir="ltr">{persianDigits(member.phone)}</bdi> و نقش{' '}
            {staffRoleLabels[member.role]} امکان ورود به پنل را پیدا می‌کند. متن دعوت را در گام بعد برای او
            بفرستید.
          </>
        ),
      },
      revoke: {
        title: 'دسترسی ورود لغو شود؟',
        label: 'لغو دسترسی',
        icon: UserRoundMinus,
        body: { invited: false },
        text: 'دسترسی «' + member.name + '» به این سالن قطع می‌شود. پرونده و برنامهٔ کاری او باقی می‌ماند.',
      },
      disable: {
        title: 'همکار غیرفعال شود؟',
        label: 'غیرفعال کردن',
        icon: Power,
        body: { enabled: false },
        text:
          '«' +
          member.name +
          '» از برنامهٔ کاری کنار می‌رود و دیگر نمی‌تواند وارد این سالن شود. اطلاعات او حفظ می‌شود.',
      },
      enable: {
        title: 'همکار دوباره فعال شود؟',
        label: 'فعال کردن',
        icon: Power,
        body: { enabled: true },
        text:
          '«' +
          member.name +
          '» به برنامهٔ کاری برمی‌گردد.' +
          (member.invited ? ' دسترسی قبلی او به پنل هم برقرار می‌شود.' : ''),
      },
    }[action]
    return (
      <ConfirmDialog
        title={confirm.title}
        description={confirm.text}
        icon={confirm.icon}
        busy={busy}
        confirmLabel={confirm.label}
        onCancel={back.onClick}
        onConfirm={() => save(confirm.body)}
        danger={action === 'revoke' || action === 'disable'}
      />
    )
  }
  function option(type: StaffAction, Icon: LucideIcon, title: string, danger = false) {
    return (
      <button type="button" key={type} onClick={() => show(type)} data-danger={danger}>
        <Icon size={18} />
        {title}
        <ChevronLeft size={16} />
      </button>
    )
  }
  return (
    <Dialog title="پروندهٔ همکار" close={close}>
      <div className={s.stack}>
        <div className={c.identity}>
          <Avatar user={member} size={56} />
          <div>
            <h2>{member.name}</h2>
            <p>
              {staffKindLabels[member.kind]}
              {member.specialty && ' · ' + member.specialty}
            </p>
            {member.phone && (
              <a className={c.phone} href={'tel:' + member.phone} dir="ltr">
                {persianDigits(member.phone)}
              </a>
            )}
          </div>
        </div>
        <div className={c.info}>
          <div>
            <MapPin size={16} />
            {assigned.map((b) => b.name + (b.active ? '' : ' (غیرفعال)')).join('، ')}
          </div>
          {owner && (
            <div>
              <ShieldCheck size={16} />
              {staffRoleLabels[member.role]} · {accessLabel(member)}
            </div>
          )}
        </div>
        {!member.active && (
          <Notice>
            {!editable
              ? 'اشتراک فعال نیست.'
              : !hasBranch
                ? 'برای شروع کار، یک شعبهٔ فعال به این همکار اختصاص دهید.'
                : full
                  ? 'ظرفیت خدمت‌دهندگان پلن تکمیل است.'
                  : 'این همکار غیرفعال است.'}
          </Notice>
        )}
        <div className={c.options}>
          {editable && option('profile', PencilLine, 'ویرایش پرونده')}
          {member.active && option('week', CalendarDays, 'مشاهدهٔ برنامه')}
          {member.canSchedule && option('hours', Clock3, 'ساعت کاری')}
          {member.canSchedule && option('exceptions', CalendarOff, 'مرخصی و ساعت ویژه')}
        </div>
        {owner && (
          <div className={c.options}>
            {member.active && !member.invited && option('invite', UserRoundPlus, 'دعوت به پنل')}
            {member.active && member.invited && option('share', Share2, 'متن دعوت‌نامه')}
            {member.invited && option('revoke', UserRoundMinus, 'لغو دسترسی ورود', true)}
            {member.enabled
              ? option('disable', Power, 'غیرفعال کردن', true)
              : editable && hasBranch && !full && option('enable', Power, 'فعال کردن')}
          </div>
        )}
      </div>
    </Dialog>
  )
}
