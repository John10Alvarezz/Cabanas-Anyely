import { getSupabaseClient, getCurrentAdminSession } from '../lib/supabase'
import { getLocalTodayStr, addDaysToIsoDate, diffNights, parseLocalIsoDate } from '../utils/dateUtils'

const STORAGE_KEY = 'anyely_reservations_v1'

// Verificación estricta de conflicto de fechas:
// Regla hotelera: Check-in a partir de las 14:00 hrs y Check-out hasta las 12:00 hrs.
// Por ende, la noche ocupada por una reserva es desde `check_in` hasta `check_out - 1 día`.
// Si el huésped A sale el 29 (check_out = 29), el huésped B SÍ puede llegar el 29 (check_in = 29).
// Hay conflicto SÓLO SI: newCheckIn < existingCheckOut Y newCheckOut > existingCheckIn (desigualdad estricta).
export const findDateConflicts = (newCheckIn, newCheckOut, cabinId, existingReservations = [], ignoreReservationId = null) => {
  if (!newCheckIn || !newCheckOut || !cabinId) return []

  const newStartDate = parseLocalIsoDate(newCheckIn)
  const newEndDate = parseLocalIsoDate(newCheckOut)
  if (!newStartDate || !newEndDate) return []

  const newStart = newStartDate.getTime()
  const newEnd = newEndDate.getTime()

  if (newEnd <= newStart) return [] // Fechas inválidas

  return existingReservations.filter((r) => {
    if (ignoreReservationId && r.id === ignoreReservationId) return false
    if (Number(r.cabana_id) !== Number(cabinId)) return false

    const rStartDate = parseLocalIsoDate(r.check_in)
    const rEndDate = parseLocalIsoDate(r.check_out)
    if (!rStartDate || !rEndDate) return false

    // Conflicto solo si se solapan las noches:
    return newStart < rEndDate.getTime() && newEnd > rStartDate.getTime()
  })
}


// Datos iniciales de demostración para que el calendario se vea activo de inmediato
const getInitialSampleData = () => {
  const todayStr = getLocalTodayStr()
  const addDays = (days) => addDaysToIsoDate(todayStr, days)

  return [
    {
      id: 'res-demo-1',
      cabana_id: 1,
      guest_name: 'Carlos Mendoza',
      guest_phone: '+56987654321',
      guest_email: 'carlos.m@gmail.com',
      check_in: addDays(0), // Hoy
      check_out: addDays(2),
      guests_count: 4,
      nights: 2,
      total_price: 140000,
      paid_amount: 70000,
      balance_due: 70000,
      payment_status: 'paid_half',
      payment_method: 'transferencia',
      notes: 'Llegan a las 16:00 hrs. Pidieron leña adicional para estufa.',
      created_at: new Date().toISOString()
    },
    {
      id: 'res-demo-2',
      cabana_id: 2,
      guest_name: 'Familia González Soto',
      guest_phone: '+56976543210',
      guest_email: 'valeria.gonzalez@gmail.com',
      check_in: addDays(3),
      check_out: addDays(6),
      guests_count: 10,
      nights: 3,
      total_price: 360000,
      paid_amount: 360000,
      balance_due: 0,
      payment_status: 'paid_full',
      payment_method: 'transferencia',
      notes: 'Celebración de cumpleaños. Solicitan tinaja para la segunda noche.',
      created_at: new Date().toISOString()
    },
    {
      id: 'res-demo-3',
      cabana_id: 3,
      guest_name: 'Matías Riquelme',
      guest_phone: '+56965432109',
      guest_email: 'matias.r@outlook.cl',
      check_in: addDays(1), // Mañana
      check_out: addDays(4),
      guests_count: 5,
      nights: 3,
      total_price: 210000,
      paid_amount: 105000,
      balance_due: 105000,
      payment_status: 'paid_half',
      payment_method: 'efectivo',
      notes: 'Confirmado por WhatsApp. Paga saldo en efectivo al llegar.',
      created_at: new Date().toISOString()
    },
    {
      id: 'res-demo-4',
      cabana_id: 4,
      guest_name: 'Constanza Silva',
      guest_phone: '+56954321098',
      guest_email: '',
      check_in: addDays(-2),
      check_out: addDays(0), // Salida hoy
      guests_count: 2,
      nights: 2,
      total_price: 140000,
      paid_amount: 140000,
      balance_due: 0,
      payment_status: 'paid_full',
      payment_method: 'transferencia',
      notes: 'Pareja joven. Check-out pactado para las 11:30 hrs.',
      created_at: new Date().toISOString()
    },
    {
      id: 'res-demo-5',
      cabana_id: 1,
      guest_name: 'Roberto Barra',
      guest_phone: '+56943210987',
      guest_email: 'r.barra@empresa.cl',
      check_in: addDays(8),
      check_out: addDays(10),
      guests_count: 6,
      nights: 2,
      total_price: 140000,
      paid_amount: 0,
      balance_due: 140000,
      payment_status: 'pending',
      payment_method: 'transferencia',
      notes: 'Pendiente comprobante de transferencia bancaria.',
      created_at: new Date().toISOString()
    }
  ]
}

// Cargar reservas locales
export const getLocalReservations = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const initial = getInitialSampleData()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
      return initial
    }
    return JSON.parse(raw)
  } catch (e) {
    console.error('Error leyendo reservas locales:', e)
    return []
  }
}

// Guardar en local
export const setLocalReservations = (reservations) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(reservations))
}

// Obtener todas las reservas (desde Supabase si hay sesión autenticada, o fallback LocalStorage)
export const fetchAllReservations = async () => {
  const client = getSupabaseClient()
  const session = client ? await getCurrentAdminSession() : null

  if (client && session) {
    try {
      const { data, error } = await client
        .from('reservas')
        .select('*')
        .order('check_in', { ascending: true })

      if (!error && data) {
        // Mapear números y campos
        const normalized = data.map((r) => ({
          ...r,
          cabana_id: Number(r.cabana_id),
          guests_count: Number(r.guests_count || 1),
          nights: Number(r.nights || 1),
          total_price: Number(r.total_price || 0),
          paid_amount: Number(r.paid_amount || 0),
          balance_due: Number(r.balance_due || 0),
        }))
        // Sincronizar copia local
        setLocalReservations(normalized)
        return { data: normalized, source: 'supabase' }
      } else {
        console.warn('Fallo Supabase, usando respaldo local:', error)
      }
    } catch (e) {
      console.warn('Excepción al consultar Supabase:', e)
    }
  }

  // Fallback a LocalStorage
  return { data: getLocalReservations(), source: 'local' }
}

const VALID_PAYMENT_STATUSES = new Set(['paid_full', 'paid_half', 'paid_partial', 'pending'])

const normalizeAndValidateReservation = (raw, indexLabel = '') => {
  const prefix = indexLabel ? `Registro ${indexLabel}: ` : ''
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${prefix}formato de reserva inválido.`)
  }

  const cabanaId = Number(raw.cabana_id)
  if (!Number.isInteger(cabanaId) || cabanaId < 1 || cabanaId > 4) {
    throw new Error(`${prefix}cabaña inválida (debe ser entre 1 y 4).`)
  }

  const guestName = typeof raw.guest_name === 'string' ? raw.guest_name.trim().slice(0, 120) : ''
  if (!guestName) {
    throw new Error(`${prefix}el nombre del huésped es obligatorio.`)
  }

  const startDate = parseLocalIsoDate(raw.check_in)
  const endDate = parseLocalIsoDate(raw.check_out)
  if (!startDate || !endDate) {
    throw new Error(`${prefix}las fechas de check-in/check-out deben tener formato válido YYYY-MM-DD.`)
  }

  const computedNights = diffNights(raw.check_in, raw.check_out)
  if (computedNights <= 0) {
    throw new Error(`${prefix}la fecha de salida debe ser posterior a la llegada.`)
  }
  const totalPrice = Number(raw.total_price ?? 0)
  const paidAmount = Number(raw.paid_amount ?? 0)
  const guestsCount = Number(raw.guests_count ?? 1)

  if (!Number.isFinite(totalPrice) || totalPrice < 0 || !Number.isFinite(paidAmount) || paidAmount < 0) {
    throw new Error(`${prefix}los montos de pago deben ser números válidos mayores o iguales a 0.`)
  }
  if (!Number.isFinite(guestsCount) || guestsCount < 1) {
    throw new Error(`${prefix}la cantidad de huéspedes debe ser al menos 1.`)
  }

  const now = new Date().toISOString()
  const balanceDue = Math.max(0, totalPrice - paidAmount)

  let paymentStatus = VALID_PAYMENT_STATUSES.has(raw.payment_status) ? raw.payment_status : 'pending'
  if (paidAmount >= totalPrice && totalPrice > 0) {
    paymentStatus = 'paid_full'
  } else if (paidAmount === 0) {
    paymentStatus = 'pending'
  }

  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim().slice(0, 80)
    : 'res-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7)

  return {
    id,
    cabana_id: cabanaId,
    guest_name: guestName,
    guest_phone: typeof raw.guest_phone === 'string' ? raw.guest_phone.trim().slice(0, 40) : '',
    guest_email: typeof raw.guest_email === 'string' ? raw.guest_email.trim().slice(0, 120) : '',
    check_in: raw.check_in,
    check_out: raw.check_out,
    guests_count: Math.round(guestsCount),
    nights: computedNights,
    total_price: totalPrice,
    paid_amount: paidAmount,
    balance_due: balanceDue,
    payment_status: paymentStatus,
    payment_method: typeof raw.payment_method === 'string' && raw.payment_method.trim()
      ? raw.payment_method.trim().slice(0, 40)
      : 'transferencia',
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 1000) : '',
    source: typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim().slice(0, 40) : 'manual',
    created_at: typeof raw.created_at === 'string' && raw.created_at ? raw.created_at : now,
    updated_at: now
  }
}

const mapSupabaseWriteError = (error, fallbackMessage) => {
  if (error?.code === '23P01') {
    return new Error('No se puede guardar: las fechas elegidas ya están ocupadas en la base de datos para esta cabaña.')
  }
  if (error?.code === '23514') {
    return new Error('Las fechas ingresadas son inválidas (la salida debe ser posterior a la llegada).')
  }
  if (error?.code === '42501') {
    return new Error('Tu sesión expiró o no tienes permisos. Vuelve a iniciar sesión para guardar cambios.')
  }
  return new Error(`${fallbackMessage}: ${error?.message || 'Error de conexión con Supabase'}`)
}

// Guardar o actualizar una reserva
export const saveReservation = async (reservation) => {
  const isNew = !reservation.id
  const formatted = normalizeAndValidateReservation(reservation)
  const currentLocal = getLocalReservations()

  const client = getSupabaseClient()
  const session = client ? await getCurrentAdminSession() : null

  // Si hay sesión en Supabase, validar conflictos contra datos frescos en la nube
  let referenceList = currentLocal
  if (client && session) {
    const { data: remoteRows, error: fetchError } = await client
      .from('reservas')
      .select('id, cabana_id, guest_name, check_in, check_out')
      .eq('cabana_id', formatted.cabana_id)

    if (fetchError) {
      throw mapSupabaseWriteError(fetchError, 'No se pudo verificar disponibilidad en Supabase')
    }
    if (remoteRows) {
      referenceList = remoteRows
    }
  }

  // Validación estricta: NO permitir sobreescribir fechas ya reservadas en la misma cabaña
  const conflicts = findDateConflicts(
    formatted.check_in,
    formatted.check_out,
    formatted.cabana_id,
    referenceList,
    formatted.id
  )

  if (conflicts.length > 0) {
    const c = conflicts[0]
    throw new Error(
      `No se puede guardar: La Cabaña ${formatted.cabana_id} ya está reservada por ${c.guest_name} del ${c.check_in} al ${c.check_out}. Debes modificar las fechas o eliminar la reserva existente.`
    )
  }

  // Sincronizar primero con Supabase cuando hay sesión activa para no ocultar fallos
  if (client && session) {
    const { error } = await client.from('reservas').upsert(formatted)
    if (error) {
      throw mapSupabaseWriteError(error, 'Error guardando la reserva en Supabase')
    }
  }

  // Actualizar respaldo local solo tras confirmar guardado
  const existsLocally = currentLocal.some((r) => r.id === formatted.id)
  const updatedLocal = isNew || !existsLocally
    ? [formatted, ...currentLocal]
    : currentLocal.map((r) => (r.id === formatted.id ? formatted : r))
  setLocalReservations(updatedLocal)

  return formatted
}

// Eliminar una reserva
export const deleteReservation = async (id) => {
  const client = getSupabaseClient()
  const session = client ? await getCurrentAdminSession() : null

  if (client && session) {
    const { error } = await client.from('reservas').delete().eq('id', id)
    if (error) {
      throw mapSupabaseWriteError(error, 'Error eliminando la reserva en Supabase')
    }
  }

  const currentLocal = getLocalReservations()
  const updatedLocal = currentLocal.filter((r) => r.id !== id)
  setLocalReservations(updatedLocal)

  return true
}

// Exportar copia de respaldo JSON
export const exportReservationsJSON = () => {
  const data = getLocalReservations()
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `respaldo-reservas-anyely-${getLocalTodayStr()}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Importar copia de respaldo JSON con validación estricta de esquema y conflictos
export const importReservationsJSON = async (jsonString) => {
  try {
    const parsed = JSON.parse(jsonString)
    if (!Array.isArray(parsed)) {
      throw new Error('El archivo no contiene una lista válida de reservas')
    }

    const normalizedList = []
    for (let i = 0; i < parsed.length; i++) {
      const normalizedItem = normalizeAndValidateReservation(parsed[i], `#${i + 1}`)
      const conflicts = findDateConflicts(
        normalizedItem.check_in,
        normalizedItem.check_out,
        normalizedItem.cabana_id,
        normalizedList,
        normalizedItem.id
      )
      if (conflicts.length > 0) {
        throw new Error(
          `Registro #${i + 1} (${normalizedItem.guest_name}) tiene fechas superpuestas con ${conflicts[0].guest_name} en Cabaña ${normalizedItem.cabana_id}.`
        )
      }
      normalizedList.push(normalizedItem)
    }

    const client = getSupabaseClient()
    const session = client ? await getCurrentAdminSession() : null
    if (client && session && normalizedList.length > 0) {
      const { error } = await client.from('reservas').upsert(normalizedList)
      if (error) {
        throw mapSupabaseWriteError(error, 'Error sincronizando respaldo con Supabase')
      }
    }

    setLocalReservations(normalizedList)
    return { ok: true, count: normalizedList.length }
  } catch (err) {
    return { ok: false, error: err.message }
  }
}

// Marcar reserva como 100% pagada directamente (saldar deuda con 1 clic)
export const markReservationAsPaid = async (id) => {
  const currentLocal = getLocalReservations()
  const target = currentLocal.find((r) => r.id === id)
  if (!target) {
    throw new Error('No se encontró la reserva para actualizar.')
  }

  const total = Number(target.total_price || 0)
  const updated = {
    ...target,
    paid_amount: total,
    balance_due: 0,
    payment_status: 'paid_full',
    updated_at: new Date().toISOString()
  }

  const client = getSupabaseClient()
  const session = client ? await getCurrentAdminSession() : null
  if (client && session) {
    const { error } = await client.from('reservas').update({
      paid_amount: total,
      balance_due: 0,
      payment_status: 'paid_full',
      updated_at: updated.updated_at
    }).eq('id', id)

    if (error) {
      throw mapSupabaseWriteError(error, 'Error actualizando el pago en Supabase')
    }
  }

  const updatedLocal = currentLocal.map((r) => (r.id === id ? updated : r))
  setLocalReservations(updatedLocal)

  return updated
}

// Cálculo de recordatorios y alertas útiles
export const calculateReminders = (reservations) => {
  const todayStr = getLocalTodayStr()
  const tomorrowStr = addDaysToIsoDate(todayStr, 1)

  const checkInsToday = reservations.filter((r) => r.check_in === todayStr)
  const checkInsTomorrow = reservations.filter((r) => r.check_in === tomorrowStr)
  const checkOutsToday = reservations.filter((r) => r.check_out === todayStr)

  // Ahora incluye TODOS los saldos pendientes por cobrar ordenados por fecha de llegada
  const pendingBalances = reservations
    .filter((r) => Number(r.balance_due) > 0)
    .sort((a, b) => (a.check_in || '').localeCompare(b.check_in || ''))

  // Sin abono
  const unconfirmed = reservations.filter((r) => r.payment_status === 'pending')

  const totalPendingAmount = pendingBalances.reduce((acc, r) => acc + (Number(r.balance_due) || 0), 0)

  return {
    checkInsToday,
    checkInsTomorrow,
    checkOutsToday,
    pendingBalances,
    unconfirmed,
    totalPendingAmount,
    totalAlerts: checkInsToday.length + checkOutsToday.length + pendingBalances.length
  }
}

