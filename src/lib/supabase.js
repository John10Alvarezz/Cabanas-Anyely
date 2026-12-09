import { createClient } from '@supabase/supabase-js'

const SUPABASE_CONFIG_KEY = 'anyely_admin_supabase_config'

// Obtiene la configuración desde import.meta.env o desde localStorage
export const getSupabaseCredentials = () => {
  const envUrl = import.meta.env.VITE_SUPABASE_URL || ''
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

  try {
    const saved = localStorage.getItem(SUPABASE_CONFIG_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed.url && parsed.anonKey) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim(), source: 'custom' }
      }
    }
  } catch (e) {
    console.error('Error leyendo configuración de Supabase:', e)
  }

  return {
    url: envUrl.trim(),
    anonKey: envKey.trim(),
    source: envUrl && envKey ? 'env' : 'none'
  }
}

export const saveSupabaseCredentials = (url, anonKey) => {
  if (!url && !anonKey) {
    localStorage.removeItem(SUPABASE_CONFIG_KEY)
    cachedClient = null
    return
  }
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() }))
  cachedClient = null
}

let cachedClient = null

export const getSupabaseClient = () => {
  if (cachedClient) return cachedClient
  const { url, anonKey } = getSupabaseCredentials()

  if (url && anonKey) {
    try {
      cachedClient = createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'anyely_supabase_auth'
        }
      })
      return cachedClient
    } catch (e) {
      console.warn('Error inicializando Supabase client:', e)
      return null
    }
  }
  return null
}

// Obtener sesión activa de Supabase Auth
export const getCurrentAdminSession = async () => {
  const client = getSupabaseClient()
  if (!client) return null
  try {
    const { data, error } = await client.auth.getSession()
    if (error) return null
    return data?.session || null
  } catch (e) {
    return null
  }
}

// Iniciar sesión con correo y contraseña en Supabase Auth
export const signInAdmin = async (email, password) => {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase no está configurado. Configura Project URL y Anon Key primero.')
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password
  })

  if (error) {
    throw error
  }

  return data.session
}

// Cerrar sesión en Supabase Auth
export const signOutAdmin = async () => {
  const client = getSupabaseClient()
  if (!client) return
  try {
    await client.auth.signOut()
  } catch (e) {
    console.warn('Error cerrando sesión en Supabase:', e)
  }
}

// Cambiar contraseña del administrador autenticado
export const updateAdminPassword = async (newPassword) => {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error('Supabase no está configurado.')
  }
  const { data, error } = await client.auth.updateUser({
    password: newPassword
  })
  if (error) {
    throw error
  }
  return data
}

// Suscribirse a cambios de estado de autenticación
export const onAdminAuthChange = (callback) => {
  const client = getSupabaseClient()
  if (!client) return () => {}
  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
    callback(session)
  })
  return () => subscription.unsubscribe()
}

// Probar conexión a Supabase
export const testSupabaseConnection = async (testUrl, testKey) => {
  try {
    const current = getSupabaseCredentials()
    const url = (testUrl || current.url || '').trim()
    const key = (testKey || current.anonKey || '').trim()

    if (!url || !key) {
      return { ok: false, error: 'Faltan credenciales (URL o Anon Key)' }
    }

    const useCached = url === current.url && key === current.anonKey && cachedClient
    const client = useCached
      ? cachedClient
      : createClient(url, key, { auth: { persistSession: false } })

    const { error } = await client.from('reservas').select('id').limit(1)

    if (error) {
      if (error.code === '42P01') {
        return {
          ok: true,
          tableMissing: true,
          message: 'Conectado a Supabase con éxito, pero la tabla "reservas" aún no ha sido creada.'
        }
      }
      if (error.code === '42501') {
        return {
          ok: true,
          tableMissing: false,
          message: 'Conectado a Supabase con RLS protegido (inicia sesión para acceder a las reservas).'
        }
      }
      return { ok: false, error: error.message || 'Error al conectar con Supabase' }
    }

    return { ok: true, tableMissing: false, message: '¡Conexión exitosa con Supabase y tabla reservas lista!' }
  } catch (err) {
    return { ok: false, error: err.message || 'Error inesperado' }
  }
}

// Script SQL seguro para Supabase (Auth + RLS estricto)
export const SUPABASE_SQL_SCHEMA = `-- Copia y pega este script en el "SQL Editor" de tu proyecto de Supabase.
-- IMPORTANTE: En Supabase Dashboard ve a Authentication -> Sign In / Providers -> Email
-- y desactiva "Allow new users to sign up" (registro público) para que solo tú puedas crear cuentas desde el Dashboard (Authentication -> Users).

CREATE TABLE IF NOT EXISTS public.reservas (
  id TEXT PRIMARY KEY,
  cabana_id INTEGER NOT NULL,
  guest_name TEXT NOT NULL,
  guest_phone TEXT,
  guest_email TEXT,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  guests_count INTEGER DEFAULT 2,
  nights INTEGER DEFAULT 1,
  total_price NUMERIC DEFAULT 0,
  paid_amount NUMERIC DEFAULT 0,
  balance_due NUMERIC DEFAULT 0,
  payment_status TEXT DEFAULT 'pending',
  payment_method TEXT DEFAULT 'transferencia',
  notes TEXT,
  source TEXT DEFAULT 'manual',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Habilitar Row Level Security (RLS) estricto: SOLO usuarios autenticados (administrador)
ALTER TABLE public.reservas ENABLE ROW LEVEL SECURITY;

-- Eliminar política antigua insegura (si existía)
DROP POLICY IF EXISTS "Permitir todo a usuarios anon en reservas" ON public.reservas;
DROP POLICY IF EXISTS "Solo administradores autenticados en reservas" ON public.reservas;

CREATE POLICY "Solo administradores autenticados en reservas"
ON public.reservas
FOR ALL
TO authenticated
USING (auth.uid() IS NOT NULL)
WITH CHECK (auth.uid() IS NOT NULL);

-- Eliminar tabla e inseguridades antiguas de PIN en texto plano (si existían)
DROP POLICY IF EXISTS "Permitir todo a usuarios anon en configuracion" ON public.configuracion;
DROP TABLE IF EXISTS public.configuracion;

-- Integridad anti-overbooking a nivel de base de datos (impide reservas solapadas en la misma cabaña)
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reservas_fechas_validas_chk'
  ) THEN
    ALTER TABLE public.reservas
    ADD CONSTRAINT reservas_fechas_validas_chk CHECK (check_out > check_in);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reservas_sin_solapamiento_excl'
  ) THEN
    ALTER TABLE public.reservas
    ADD CONSTRAINT reservas_sin_solapamiento_excl
    EXCLUDE USING gist (
      cabana_id WITH =,
      daterange(check_in, check_out, '[)') WITH &&
    );
  END IF;
END $$;
`
