import manifest from '../../../package.json'
import s from './AppVersion.module.css'

export function AppVersion({ className = '' }: { className?: string }) {
  return (
    <small className={s.version + ' ' + className} dir="rtl">
      نسخه <bdi dir="ltr">{manifest.version}</bdi>
    </small>
  )
}
