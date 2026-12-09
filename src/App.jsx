import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { ThemeProvider } from './context/ThemeContext'
import Header from './components/Header'
import Hero from './components/Hero'
import Cabanas from './components/Cabanas'
import Tinajas from './components/Tinajas'
import Cotizador from './components/Cotizador'
import Ubicacion from './components/Ubicacion'
import QuienesSomos from './components/QuienesSomos'
import Resenas from './components/Resenas'
import FAQ from './components/FAQ'
import Footer from './components/Footer'

const AdminLoginModal = lazy(() => import('./components/admin/AdminLoginModal'))
const AdminDashboard = lazy(() => import('./components/admin/AdminDashboard'))

const cleanupLegacyAuthStorage = () => {
  try {
    localStorage.removeItem('anyely_admin_pin')
    localStorage.removeItem('anyely_admin_login_attempts')
    sessionStorage.removeItem('anyely_admin_authenticated')
  } catch (e) {
    // Ignorar errores de almacenamiento restringido
  }
}

function App() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [adminSession, setAdminSession] = useState(null)
  const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false)
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false)
  const authUnsubscribeRef = useRef(null)

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50)
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  const ensureAuthInitialized = async () => {
    const supabaseMod = await import('./lib/supabase')
    if (!authUnsubscribeRef.current) {
      authUnsubscribeRef.current = supabaseMod.onAdminAuthChange((session) => {
        setAdminSession(session)
        if (!session) {
          setIsAdminDashboardOpen(false)
        }
      })
    }
    return supabaseMod
  }

  // Cargar módulo de autenticación solo si hay #admin o una sesión previa almacenada
  useEffect(() => {
    cleanupLegacyAuthStorage()

    let isMounted = true
    const hasStoredAuth = (() => {
      try {
        return Boolean(localStorage.getItem('anyely_supabase_auth'))
      } catch (e) {
        return false
      }
    })()

    const checkAndOpenAdmin = async () => {
      const { getCurrentAdminSession } = await ensureAuthInitialized()
      const session = await getCurrentAdminSession()
      if (!isMounted) return
      setAdminSession(session)

      if (window.location.hash === '#admin') {
        if (session) {
          setIsAdminDashboardOpen(true)
          setIsAdminLoginOpen(false)
        } else {
          setIsAdminDashboardOpen(false)
          setIsAdminLoginOpen(true)
        }
      }
    }

    if (window.location.hash === '#admin' || hasStoredAuth) {
      checkAndOpenAdmin()
    }

    const handleHashChange = () => {
      if (window.location.hash === '#admin') {
        checkAndOpenAdmin()
      }
    }

    window.addEventListener('hashchange', handleHashChange)
    return () => {
      isMounted = false
      window.removeEventListener('hashchange', handleHashChange)
      if (authUnsubscribeRef.current) {
        authUnsubscribeRef.current()
        authUnsubscribeRef.current = null
      }
    }
  }, [])

  const handleOpenAdminTrigger = async () => {
    const { getCurrentAdminSession } = await ensureAuthInitialized()
    const session = adminSession || (await getCurrentAdminSession())
    if (session) {
      setAdminSession(session)
      setIsAdminDashboardOpen(true)
      window.location.hash = '#admin'
    } else {
      setIsAdminLoginOpen(true)
    }
  }

  const handleLoginSuccess = async (session) => {
    await ensureAuthInitialized()
    setAdminSession(session)
    window.location.hash = '#admin'
    setIsAdminLoginOpen(false)
    setIsAdminDashboardOpen(true)
  }

  const handleCloseDashboard = async () => {
    const { signOutAdmin } = await import('./lib/supabase')
    await signOutAdmin()
    setAdminSession(null)
    setIsAdminDashboardOpen(false)
    setIsAdminLoginOpen(false)
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname)
    }
  }

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-white dark:bg-gray-900 transition-colors duration-300">
        <Header isScrolled={isScrolled} />
        <Hero />
        <Cabanas />
        <Tinajas />
        <Cotizador />
        <Ubicacion />
        <QuienesSomos />
        <Resenas />
        <FAQ />
        <Footer onOpenAdmin={handleOpenAdminTrigger} />

        {/* Carga bajo demanda del módulo administrativo */}
        {(isAdminLoginOpen || isAdminDashboardOpen) && (
          <Suspense
            fallback={
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <AdminLoginModal
              isOpen={isAdminLoginOpen}
              onClose={() => {
                setIsAdminLoginOpen(false)
                if (window.location.hash === '#admin') {
                  window.history.replaceState(null, '', window.location.pathname)
                }
              }}
              onLoginSuccess={handleLoginSuccess}
            />

            <AdminDashboard
              isOpen={isAdminDashboardOpen && Boolean(adminSession)}
              userEmail={adminSession?.user?.email}
              onClose={handleCloseDashboard}
            />
          </Suspense>
        )}
      </div>
    </ThemeProvider>
  )
}

export default App
