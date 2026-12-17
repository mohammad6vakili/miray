import { UserRound } from 'lucide-react'
import type { User } from '@/lib/api'
import a from './Account.module.css'

export function Avatar({ user, size = 40 }: { user: Pick<User, 'name' | 'avatar'>; size?: number }) {
  const initial = user.name?.match(/\p{L}/u)?.[0]
  return (
    <span
      className={a.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
    >
      {user.avatar ? (
        <img src={user.avatar} alt="" width={size} height={size} />
      ) : (
        initial || <UserRound size={Math.round(size * 0.52)} strokeWidth={1.8} />
      )}
    </span>
  )
}
