'use client'

import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, type WalletBalance } from '@/lib/api'
import { handleFailure, useDashboard } from '../shared'

function useBalance() {
  const { salon } = useDashboard()
  const salonId = salon?.staff ? undefined : salon?.id
  const path = usePathname()
  const reading = useRef<AbortController | null>(null)
  // Undefined until the first response, null if the latest balance is unavailable.
  const [balance, setBalance] = useState<WalletBalance | null>()
  const [loading, setLoading] = useState(false)

  const publish = useCallback((next: WalletBalance | null) => {
    reading.current?.abort()
    setLoading(false)
    setBalance(next && { available: next.available, held: next.held })
  }, [])

  const reload = useCallback(async () => {
    if (!salonId) return
    reading.current?.abort()
    const request = new AbortController()
    reading.current = request
    setLoading(true)
    try {
      const next = await api<WalletBalance>(
        '/salons/' + salonId + '/wallet/balance',
        'GET',
        undefined,
        request.signal,
      )
      if (!request.signal.aborted) setBalance(next)
    } catch (err) {
      if (request.signal.aborted) return
      setBalance(null)
      handleFailure(err)
    } finally {
      if (!request.signal.aborted) setLoading(false)
    }
  }, [salonId])

  useEffect(() => {
    // The full wallet publishes its own reads and transactions, including reserved funds.
    if (!salonId || path === '/dashboard/wallet') return
    let active = true
    queueMicrotask(() => {
      if (active) void reload()
    })
    window.addEventListener('focus', reload)
    return () => {
      active = false
      reading.current?.abort()
      window.removeEventListener('focus', reload)
    }
  }, [path, reload, salonId])

  return { balance, loading, reload, publish }
}

const WalletContext = createContext<ReturnType<typeof useBalance> | null>(null)

export function WalletBalanceProvider({ children }: { children: ReactNode }) {
  const value = useBalance()
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

export function useWalletBalance() {
  const value = useContext(WalletContext)
  if (!value) throw new Error('Missing wallet context')
  return value
}
