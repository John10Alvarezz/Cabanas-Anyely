import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Mail, Lock, KeyRound, X, ShieldCheck, Eye, EyeOff, Database, AlertCircle } from 'lucide-react'
import { getSupabaseCredentials, saveSupabaseCredentials, signInAdmin } from '../../lib/supabase'

const translateAuthError = (error) => {
  const msg = (error?.message || '').toLowerCase()
  if (msg.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.'
  }
  if (msg.includes('email not confirmed')) {
    return 'El correo aún no está confirmado en Supabase Auth.'
  }
  if (msg.includes('too many requests') || msg.includes('rate limit')) {
    return 'Demasiados intentos fallidos. Espera un momento antes de volver a intentar.'
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Error de conexión con Supabase. Verifica tu internet o las credenciales del proyecto.'
  }
  return error?.message || 'No se pudo iniciar sesión.'
}

const AdminLoginModal = ({ isOpen, onClose, onLoginSuccess }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(false)

  // Configuración inicial de Supabase en caso de que falte .env
  const [hasSupabase, setHasSupabase] = useState(false)
  const [showSetup, setShowSetup] = useState(false)
  const [setupUrl, setSetupUrl] = useState('')
  const [setupKey, setSetupKey] = useState('')

  const emailRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      const creds = getSupabaseCredentials()
      const configured = Boolean(creds.url && creds.anonKey)
      setHasSupabase(configured)
      setShowSetup(!configured)
      setSetupUrl(creds.url || '')
      setSetupKey(creds.anonKey || '')
      setPassword('')
      setErrorMsg('')
      setLoading(false)
      if (configured) {
        setTimeout(() => emailRef.current?.focus(), 150)
      }
    }
  }, [isOpen])

  if (!isOpen) return null

  const triggerShake = () => {
    setShake(true)
    setTimeout(() => setShake(false), 500)
  }

  const handleSaveSetup = (e) => {
    e.preventDefault()
    if (!setupUrl.trim() || !setupKey.trim()) {
      setErrorMsg('Ingresa la URL y la Anon Key de Supabase.')
      return
    }
    saveSupabaseCredentials(setupUrl.trim(), setupKey.trim())
    setHasSupabase(true)
    setShowSetup(false)
    setErrorMsg('')
    setTimeout(() => emailRef.current?.focus(), 100)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (loading) return

    if (!email.trim() || !password) {
      setErrorMsg('Ingresa tu correo y contraseña de administrador.')
      triggerShake()
      return
    }

    setLoading(true)
    setErrorMsg('')

    try {
      const session = await signInAdmin(email, password)
      if (!session) {
        throw new Error('No se recibió una sesión válida.')
      }
      setPassword('')
      onLoginSuccess(session)
    } catch (err) {
      setErrorMsg(translateAuthError(err))
      triggerShake()
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose()
    }
  }

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md"
        onKeyDown={handleKeyDown}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: 0,
            x: shake ? [-12, 12, -8, 8, -4, 4, 0] : 0
          }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.25 }}
          className="relative w-full max-w-sm bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 p-5 sm:p-6 overflow-hidden"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            title="Cerrar"
            aria-label="Cerrar modal de inicio de sesión"
          >
            <X size={18} />
          </button>

          <div className="text-center mb-5">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-3 shadow-inner bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400">
              <ShieldCheck size={28} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white">
              Acceso Administrativo
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Cabañas Anyely • Gestión de Reservas
            </p>
          </div>

          {showSetup ? (
            <form onSubmit={handleSaveSetup} className="space-y-3">
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Database size={16} className="shrink-0 mt-0.5" />
                <span>Conecta tu proyecto de Supabase para habilitar el inicio de sesión seguro.</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://tu-proyecto.supabase.co"
                  value={setupUrl}
                  onChange={(e) => setSetupUrl(e.target.value)}
                  className="w-full py-2.5 px-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Supabase Anon Key
                </label>
                <input
                  type="password"
                  required
                  placeholder="eyJhbGciOi..."
                  value={setupKey}
                  onChange={(e) => setSetupKey(e.target.value)}
                  className="w-full py-2.5 px-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>

              {errorMsg && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-600 dark:text-rose-400 font-medium flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold shadow-lg shadow-primary-600/20 active:scale-95 transition-all text-sm"
              >
                Guardar y Continuar
              </button>

              {hasSupabase && (
                <button
                  type="button"
                  onClick={() => setShowSetup(false)}
                  className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                >
                  Volver al inicio de sesión
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Correo de Administrador
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input
                    ref={emailRef}
                    type="email"
                    autoComplete="username"
                    required
                    disabled={loading}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@tudominio.cl"
                    className="w-full pl-10 pr-3 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-3 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-600 dark:text-rose-400 font-medium flex items-center gap-2"
                >
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              <button
                type="submit"
                disabled={loading || !email.trim() || !password}
                className="w-full py-3 px-4 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold shadow-lg shadow-primary-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 text-sm"
              >
                <KeyRound size={17} />
                <span>{loading ? 'Verificando...' : 'Ingresar al Sistema'}</span>
              </button>
            </form>
          )}

          <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 text-[11px] text-center text-gray-400 dark:text-gray-500">
            Autenticación protegida por Supabase Auth & RLS
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}

export default AdminLoginModal
