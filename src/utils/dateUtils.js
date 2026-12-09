// Utilidades de fecha en hora local (evita desfases UTC en Chile)

export const formatLocalDate = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const parseLocalIsoDate = (isoDateStr) => {
  if (!isoDateStr || typeof isoDateStr !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDateStr.trim())
  if (!match) return null
  const [, yStr, mStr, dStr] = match
  const y = Number(yStr)
  const m = Number(mStr)
  const d = Number(dStr)
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null
  }
  return date
}

export const getLocalTodayStr = () => formatLocalDate(new Date())

export const addDaysToIsoDate = (isoDateStr, days) => {
  const base = parseLocalIsoDate(isoDateStr) || new Date()
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days)
  return formatLocalDate(next)
}

export const diffNights = (checkInStr, checkOutStr) => {
  const start = parseLocalIsoDate(checkInStr)
  const end = parseLocalIsoDate(checkOutStr)
  if (!start || !end) return 0
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
}

export const buildCalendarCells = (year, month) => {
  const firstDayOfMonth = new Date(year, month, 1)
  const lastDayOfMonth = new Date(year, month + 1, 0)
  const totalDays = lastDayOfMonth.getDate()

  let startingDayOfWeek = firstDayOfMonth.getDay() - 1
  if (startingDayOfWeek === -1) startingDayOfWeek = 6

  const prevMonthLastDay = new Date(year, month, 0).getDate()
  const prevDays = []
  for (let i = startingDayOfWeek - 1; i >= 0; i--) {
    const d = prevMonthLastDay - i
    const dateObj = new Date(year, month - 1, d)
    prevDays.push({
      day: d,
      monthOffset: -1,
      dateString: formatLocalDate(dateObj)
    })
  }

  const currentMonthDays = []
  for (let d = 1; d <= totalDays; d++) {
    const dateObj = new Date(year, month, d)
    currentMonthDays.push({
      day: d,
      monthOffset: 0,
      dateString: formatLocalDate(dateObj)
    })
  }

  const remainingDaysCount = (7 - ((prevDays.length + currentMonthDays.length) % 7)) % 7
  const nextDays = []
  for (let d = 1; d <= remainingDaysCount; d++) {
    const dateObj = new Date(year, month + 1, d)
    nextDays.push({
      day: d,
      monthOffset: 1,
      dateString: formatLocalDate(dateObj)
    })
  }

  return {
    currentMonthDays,
    allCalendarCells: [...prevDays, ...currentMonthDays, ...nextDays]
  }
}
