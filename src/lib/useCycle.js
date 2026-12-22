import { useCallback, useMemo } from 'react'
import { useStore } from './store'
import { cycleStats, dayMap } from './period'
import { todayISO } from './dates'

export function useCycle() {
  const { list, add, update, remove, settings, meSlot, nameOf } = useStore()
  const items = list('cycle-day')
  const today = todayISO()
  const days = useMemo(() => items.map((i) => ({ ...i.data, id: i.id })), [items])
  const stats = useMemo(() => cycleStats(days, settings), [days, settings, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const map = useMemo(() => dayMap(stats), [stats])
  const trackerSlot = settings.trackerSlot || '2'

  const logFor = useCallback((date) => days.find((d) => d.date === date), [days])

  // Merge a patch into a day's log; removes the log if it becomes empty
  const saveDay = useCallback(async (date, patch) => {
    const existing = items.find((i) => i.data.date === date)
    const data = { ...(existing?.data || { date }), ...patch, date }
    const empty = !data.flow && !data.symptoms?.length && !data.moods?.length && (!data.discharge || data.discharge === 'None')
      && (!data.sex || data.sex === 'None') && !data.temp && !data.pill && !data.note
    if (existing && empty) return remove(existing.id)
    if (existing) return update(existing.id, data)
    if (!empty) return add('cycle-day', data)
  }, [items, add, update, remove])

  return { days, stats, map, logFor, saveDay, trackerSlot, trackerName: nameOf(trackerSlot), isTracker: meSlot === trackerSlot }
}
