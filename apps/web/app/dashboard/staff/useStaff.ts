import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type Salon, type StaffMember, type StaffRoster } from '@/lib/api'
import { handleFailure, useDashboard } from '../shared'
import { tehranDay } from '../settings/calendar'

export type StaffChanges = Partial<StaffMember> & { password?: string; ownProfile?: true }

export function useToday() {
  const [day, setDay] = useState(() => tehranDay())
  useEffect(() => {
    const update = () => setDay(tehranDay())
    const timer = window.setInterval(update, 60000)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', update)
    }
  }, [])
  return day
}

export function useStaff(salon: Salon) {
  const { refresh } = useDashboard()
  const path = '/salons/' + salon.id + '/staff'
  const [roster, setRoster] = useState<StaffRoster>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const reading = useRef<AbortController>(null)
  const writing = useRef<AbortController>(null)
  const reload = useCallback(async () => {
    if (writing.current) return
    reading.current?.abort()
    const request = new AbortController()
    reading.current = request
    setError(false)
    try {
      const result = await api<StaffRoster>(path, 'GET', undefined, request.signal)
      if (!request.signal.aborted) setRoster(result)
    } catch (reason) {
      if (request.signal.aborted) return
      setError(true)
      handleFailure(reason)
      if (reason instanceof ApiError && [401, 403, 404].includes(reason.status)) {
        setRoster(undefined)
        void refresh().catch(handleFailure)
      }
    }
  }, [path, refresh])

  useEffect(() => {
    void reload()
    window.addEventListener('focus', reload)
    return () => {
      reading.current?.abort()
      window.removeEventListener('focus', reload)
    }
  }, [reload, salon.billingRevision, salon.suspended, salon.expiresAt])
  useEffect(() => () => writing.current?.abort(), [])

  async function save(member: StaffMember | undefined, changes: StaffChanges) {
    if (writing.current) return
    reading.current?.abort()
    const request = new AbortController()
    writing.current = request
    setBusy(true)
    try {
      const result = await api<StaffRoster>(
        member ? path + '/' + member.id : path,
        member ? 'PATCH' : 'POST',
        member ? { ...changes, version: member.version } : changes,
        request.signal,
      )
      if (request.signal.aborted) return
      setRoster(result)
      setError(false)
      return result
    } catch (reason) {
      if (request.signal.aborted) return
      handleFailure(reason)
      if (reason instanceof ApiError && [403, 404, 409].includes(reason.status)) {
        writing.current = null
        void reload()
      }
    } finally {
      writing.current = null
      setBusy(false)
    }
  }
  return { roster, error, busy, save, reload, path }
}
