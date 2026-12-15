'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { errorMessage } from './shared'

export function useCollection<T>(path: string) {
  const [items, setItems] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const count = useRef(0)

  const reload = useCallback(async () => {
    const request = ++count.current
    setError('')
    try {
      const next = await api<T[]>(path)
      if (request === count.current) setItems(next)
    } catch (err) {
      if (request === count.current) setError(errorMessage(err))
    }
  }, [path])

  useEffect(() => {
    reload()
    return () => {
      count.current++
    }
  }, [reload])
  return { items, error, reload }
}
