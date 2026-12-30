'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { ApiError } from '@/lib/api'

export class LaunchWait extends Error {}

export function isTemporaryLaunchError(error: unknown) {
  return (
    error instanceof LaunchWait ||
    (error instanceof ApiError && (error.status >= 500 || [0, 408, 425, 429].includes(error.status)))
  )
}

export function useLaunchRetry(run: (signal: AbortSignal) => Promise<void>) {
  const attempt = useEffectEvent(run)
  const [restart, setRestart] = useState(0)
  const [status, setStatus] = useState<{ waiting: boolean; error?: unknown }>({ waiting: true })

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    let failures = 0
    let running = false
    let stopped = false

    async function execute() {
      if (running || stopped || controller.signal.aborted) return
      window.clearTimeout(timer)
      running = true
      setStatus((previous) => ({ ...previous, waiting: true }))
      try {
        await attempt(controller.signal)
        stopped = true
      } catch (error) {
        if (controller.signal.aborted) return
        const temporary = isTemporaryLaunchError(error)
        setStatus({ waiting: temporary, error })
        if (temporary) {
          const delay = Math.min(12000, 1000 * 2 ** Math.min(failures++, 4))
          timer = window.setTimeout(execute, delay)
        } else {
          stopped = true
        }
      } finally {
        running = false
      }
    }

    void execute()
    window.addEventListener('online', execute)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.removeEventListener('online', execute)
    }
  }, [restart])

  return { ...status, retry: () => setRestart((previous) => previous + 1) }
}
