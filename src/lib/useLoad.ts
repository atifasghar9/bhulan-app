import { useCallback, useEffect, useState } from 'react'
import { errMsg } from './format'

/** Load data for a page; returns data, error and a reload function. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)

  const reload = useCallback(async () => {
    setLoading(true)
    try { setData(await run()); setError('') } catch (e) { setError(errMsg(e)) }
    setLoading(false)
  }, [run])

  useEffect(() => { reload() }, [reload])
  return { data, error, loading, reload }
}
