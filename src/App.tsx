import {
  BarChart3,
  Clock,
  Database,
  Globe2,
  Orbit,
  Radar,
  Scale,
  Search,
  Sparkles,
  Terminal,
  User,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  fetchCatalogs,
  fetchCountriesIndex,
  fetchHealth,
} from './services/apiClient'
import { useAppStore } from './store/useAppStore'

const GlobeView = lazy(() => import('./components/GlobeView'))
const FlatMapView = lazy(() => import('./components/FlatMapView'))
const RegionDetailDrawer = lazy(() => import('./components/RegionDetailDrawer'))
const TimelineDrawer = lazy(() => import('./components/TimelineDrawer'))
const ComparatorModal = lazy(() => import('./components/ComparatorModal'))
const SqlInspectorDrawer = lazy(() => import('./components/SqlInspectorDrawer'))
const DemoUserModal = lazy(() => import('./components/DemoUserModal'))
const EasterEggsModal = lazy(() => import('./components/EasterEggsModal'))

const PLANET_LABELS: Record<string, string> = {
  Sun: 'El Sol',
  Mercury: 'Mercurio',
  Venus: 'Venus',
  Earth: 'La Tierra',
  Mars: 'Marte',
  Jupiter: 'Júpiter',
  Saturn: 'Saturno',
  Uranus: 'Urano',
  Neptune: 'Neptuno',
}

function App() {
  const viewMode = useAppStore((state) => state.viewMode)
  const setViewMode = useAppStore((state) => state.setViewMode)
  const currentPlanet = useAppStore((state) => state.currentPlanet)
  const selectionLevel = useAppStore((state) => state.selectionLevel)
  const selectedRegionData = useAppStore((state) => state.selectedRegionData)
  const selectedCountryCode = useAppStore((state) => state.selectedCountryCode)
  const selectedContinentKey = useAppStore((state) => state.selectedContinentKey)

  const activePanel = useAppStore((state) => state.activePanel)
  const openPanel = useAppStore((state) => state.openPanel)
  const closePanels = useAppStore((state) => state.closePanels)
  const openCompareWith = useAppStore((state) => state.openCompareWith)
  const selectCountry = useAppStore((state) => state.selectCountry)
  const selectGlobal = useAppStore((state) => state.selectGlobal)

  const health = useAppStore((state) => state.health)
  const healthError = useAppStore((state) => state.healthError)
  const catalogs = useAppStore((state) => state.catalogs)
  const countriesIndex = useAppStore((state) => state.countriesIndex)
  const activeDemoUserId = useAppStore((state) => state.activeDemoUserId)
  const sqlLog = useAppStore((state) => state.sqlLog)
  const lastSqlToast = useAppStore((state) => state.lastSqlToast)
  const dismissSqlToast = useAppStore((state) => state.dismissSqlToast)

  const setHealth = useAppStore((state) => state.setHealth)
  const setCatalogs = useAppStore((state) => state.setCatalogs)
  const setCountriesIndex = useAppStore((state) => state.setCountriesIndex)

  const [isLoaded, setIsLoaded] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const timeout = setTimeout(() => setIsLoaded(true), 700)
    return () => clearTimeout(timeout)
  }, [])

  // Accesibilidad: tecla Escape cierra paneles o buscador
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false)
          setSearchQuery('')
        } else if (activePanel !== 'NONE') {
          closePanels()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [searchOpen, activePanel, closePanels])

  // Bootstrap real desde PostgreSQL 16 via /api
  useEffect(() => {
    let active = true
    Promise.all([fetchHealth(), fetchCatalogs(), fetchCountriesIndex()])
      .then(([h, cats, countries]) => {
        if (!active) return
        setHealth(h, false)
        setCatalogs(cats)
        setCountriesIndex(countries)
      })
      .catch(() => {
        if (active) setHealth(null, true)
      })
    return () => {
      active = false
    }
  }, [setHealth, setCatalogs, setCountriesIndex])

  // Auto-ocultar micro-toast SQL despues de 3.5s
  useEffect(() => {
    if (!lastSqlToast) return
    const timer = setTimeout(() => dismissSqlToast(), 3500)
    return () => clearTimeout(timer)
  }, [lastSqlToast, dismissSqlToast])

  const activeCountrySummary = useMemo(() => {
    if (selectionLevel !== 'COUNTRY') return null
    const code = selectedCountryCode || selectedRegionData?.ISO3
    const admin = selectedRegionData?.ADMIN
    return (
      countriesIndex.find(
        (c) =>
          (code && c.codigo_pais === code) ||
          (admin && c.nombre_geojson?.toLowerCase() === admin.toLowerCase()),
      ) ?? null
    )
  }, [selectionLevel, selectedCountryCode, selectedRegionData, countriesIndex])

  const activeUser = useMemo(() => {
    return (
      catalogs?.usuariosDemo.find((u) => u.id_usuario === activeDemoUserId) ?? null
    )
  }, [catalogs, activeDemoUserId])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q.length < 1) return []
    return countriesIndex
      .filter(
        (c) =>
          c.nombre_pais.toLowerCase().includes(q) ||
          c.codigo_pais.toLowerCase().includes(q) ||
          (c.capital && c.capital.toLowerCase().includes(q)) ||
          (c.nombre_geojson && c.nombre_geojson.toLowerCase().includes(q)),
      )
      .slice(0, 8)
  }, [searchQuery, countriesIndex])

  const isPlanetMode = viewMode === '3D' && currentPlanet !== 'Earth'

  if (!isLoaded) {
    return (
      <main className="flex h-screen w-screen items-center justify-center bg-slate-950 text-cyan-300">
        <p className="animate-pulse px-4 text-center text-xs font-medium tracking-[0.3em] sm:text-sm">
          CALIBRANDO SENSORES ORBITALES...
        </p>
      </main>
    )
  }

  return (
    <main className="relative flex h-screen w-screen overflow-hidden bg-slate-950 text-white">
      {/* Canvas 3D / 2D con lazy loading */}
      <div className="absolute inset-0 z-0">
        <Suspense
          fallback={
            <div className="flex h-full w-full items-center justify-center bg-slate-950 text-xs tracking-widest text-cyan-300">
              CARGANDO MOTOR GEOESPACIAL...
            </div>
          }
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={viewMode}
              className="h-full w-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {viewMode === '3D' ? (
                <motion.div
                  className="h-full w-full"
                  initial={{ scale: 0.88, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', bounce: 0.3, duration: 0.85 }}
                >
                  <GlobeView />
                </motion.div>
              ) : (
                <FlatMapView />
              )}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </div>

      {/* Barra Superior Limpia */}
      <header className="pointer-events-none fixed top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 sm:top-4 sm:left-4 sm:right-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Volver a vista global de AtmoScope en 3D"
            onClick={() => {
              selectGlobal()
              setViewMode('3D')
            }}
            className="flex items-center gap-2 rounded-full border border-cyan-500/25 bg-slate-900/85 px-3.5 py-2 shadow-[0_0_20px_rgba(34,211,238,0.12)] backdrop-blur-md transition hover:border-cyan-400/50"
          >
            <Radar className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span className="bg-gradient-to-r from-cyan-300 to-blue-500 bg-clip-text text-xs font-bold uppercase tracking-[0.2em] text-transparent">
              AtmoScope
            </span>
          </button>

          <div
            className="hidden items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-[11px] font-medium text-slate-300 backdrop-blur-md md:flex"
            title={
              health
                ? `${health.postgresVersion} (${health.databaseName})`
                : 'Estado del backend PostgreSQL'
            }
          >
            <Database className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span
              className={`h-2 w-2 rounded-full ${
                health
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : healthError
                    ? 'bg-amber-400'
                    : 'bg-cyan-400 animate-pulse'
              }`}
            />
            <span>
              {health
                ? `PG16 · ${health.counts.paises} países`
                : healthError
                  ? 'API offline'
                  : 'Conectando...'}
            </span>
          </div>

          {viewMode === '2D' && (
            <button
              type="button"
              onClick={() => setViewMode('3D')}
              className="flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-cyan-200 backdrop-blur-md transition hover:bg-cyan-500/15"
            >
              <Globe2 className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span>Órbita 3D</span>
            </button>
          )}

          {/* Buscador rapido de paises/capitales */}
          <div className="relative">
            {searchOpen ? (
              <div className="flex items-center gap-1.5 rounded-full border border-cyan-400/50 bg-slate-900/95 px-3 py-1.5 backdrop-blur-md">
                <Search className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <input
                  type="text"
                  autoFocus
                  aria-label="Buscar país, capital o código ISO"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="País, capital o ISO..."
                  className="w-36 bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none sm:w-48"
                />
                <button
                  type="button"
                  aria-label="Cerrar buscador"
                  onClick={() => {
                    setSearchOpen(false)
                    setSearchQuery('')
                  }}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Abrir buscador de país o capital"
                aria-expanded={searchOpen}
                className="flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/85 px-3 py-1.5 text-xs text-slate-300 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-cyan-200"
              >
                <Search className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span className="hidden sm:inline">Buscar</span>
              </button>
            )}

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 top-11 z-50 w-64 overflow-hidden rounded-xl border border-cyan-500/30 bg-slate-950/95 shadow-2xl backdrop-blur-xl">
                {searchResults.map((c) => (
                  <button
                    key={c.codigo_pais}
                    type="button"
                    onClick={() => {
                      selectCountry(c.codigo_pais)
                      setViewMode('2D')
                      setSearchOpen(false)
                      setSearchQuery('')
                    }}
                    className="flex w-full items-center justify-between border-b border-slate-800/70 px-3 py-2 text-left text-xs transition last:border-b-0 hover:bg-cyan-500/15"
                  >
                    <div>
                      <p className="font-semibold text-white">{c.nombre_pais}</p>
                      <p className="text-[10px] text-slate-400">
                        {c.capital ? `${c.capital} · ` : ''}
                        {c.nombre_continente}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-cyan-300">{c.codigo_pais}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Derecha: 4 botones limpios bajo demanda */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Abrir panel climático global"
            onClick={() => {
              selectGlobal()
              openPanel('DETAIL')
            }}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition sm:px-3 ${
              activePanel === 'DETAIL' && selectionLevel === 'GLOBAL'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-cyan-400/50'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span className="hidden sm:inline">Global</span>
          </button>

          <button
            type="button"
            aria-label="Abrir comparador climático"
            onClick={() => openPanel(activePanel === 'COMPARE' ? 'NONE' : 'COMPARE')}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition sm:px-3 ${
              activePanel === 'COMPARE'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-cyan-400/50'
            }`}
          >
            <Scale className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="hidden sm:inline">Comparar</span>
          </button>

          <button
            type="button"
            aria-label="Abrir simulador de usuario demo y DML"
            onClick={() => openPanel(activePanel === 'USER' ? 'NONE' : 'USER')}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition sm:px-3 ${
              activePanel === 'USER'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-emerald-400/50'
            }`}
          >
            <User className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span className="hidden lg:inline">{activeUser?.username ?? 'Usuario'}</span>
          </button>

          <button
            type="button"
            aria-label="Abrir consola Rayos-X SQL estilo phpMyAdmin"
            onClick={() => openPanel(activePanel === 'SQL' ? 'NONE' : 'SQL')}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold backdrop-blur-md transition sm:px-3 ${
              activePanel === 'SQL'
                ? 'border-cyan-400 bg-cyan-500/25 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                : 'border-cyan-500/35 bg-slate-900/90 text-cyan-200 hover:border-cyan-400'
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            <span className="hidden sm:inline">Rayos-X SQL</span>
            <span className="rounded-full bg-cyan-500/25 px-1.5 py-0.2 font-mono text-[10px] text-cyan-200">
              {sqlLog.length}
            </span>
          </button>
        </div>
      </header>

      {/* Micro-Toast SQL no intrusivo */}
      <AnimatePresence>
        {lastSqlToast && activePanel !== 'SQL' && (
          <motion.button
            type="button"
            aria-label="Inspeccionar última consulta SQL ejecutada"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            onClick={() => openPanel('SQL')}
            className="fixed top-16 right-3 z-20 hidden items-center gap-2 rounded-full border border-cyan-500/30 bg-slate-950/90 px-3 py-1 font-mono text-[10px] text-slate-300 shadow-lg backdrop-blur-md transition hover:border-cyan-400 sm:right-4 sm:flex"
          >
            <span className="font-bold text-emerald-300">{lastSqlToast.operation}</span>
            <span className="max-w-[160px] truncate text-cyan-200">
              {lastSqlToast.tables.slice(0, 2).join(', ')}
            </span>
            <span className="text-slate-400">{lastSqlToast.durationMs}ms</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Capsula Flotante Inferior NO Intrusiva ("Mapa Primero") */}
      <AnimatePresence>
        {activePanel === 'NONE' && (
          <motion.div
            initial={{ opacity: 0, y: 24, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 24, x: '-50%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="fixed bottom-3 left-1/2 z-30 flex w-[calc(100%-1rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-500/25 bg-slate-900/90 px-3.5 py-2.5 shadow-[0_0_30px_rgba(6,182,212,0.16)] backdrop-blur-xl sm:bottom-4 sm:px-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {isPlanetMode ? (
                <Orbit className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              ) : (
                <Globe2 className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white sm:text-sm">
                  {isPlanetMode
                    ? PLANET_LABELS[currentPlanet] || currentPlanet
                    : selectionLevel === 'COUNTRY'
                      ? activeCountrySummary?.nombre_pais ||
                        selectedRegionData?.ADMIN ||
                        selectedCountryCode ||
                        'País'
                      : selectionLevel === 'CONTINENT'
                        ? selectedContinentKey || 'Continente'
                        : 'Planeta Tierra · Global'}
                </p>
                <p className="truncate text-[10px] text-slate-300">
                  {isPlanetMode
                    ? 'Datos NASA reales en PostgreSQL · Pulsa "Ver Ficha"'
                    : selectionLevel === 'COUNTRY' && activeCountrySummary
                      ? `${activeCountrySummary.nombre_continente}${
                          activeCountrySummary.co2_anual_mt !== null
                            ? ` · CO₂: ${activeCountrySummary.co2_anual_mt.toFixed(1)} Mt`
                            : ''
                        }`
                      : selectionLevel === 'CONTINENT'
                        ? 'Agregación ponderada en vw_medicion_continente'
                        : 'Toca un país o abre una herramienta bajo demanda'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => openPanel('DETAIL')}
                className="flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ver Ficha</span>
              </button>

              {!isPlanetMode && (
                <button
                  type="button"
                  onClick={() => openPanel('TIMELINE')}
                  className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  <Clock className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Timeline</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  openCompareWith(
                    isPlanetMode
                      ? { type: 'PLANETA_VS_PLANETA', a: 'Earth', b: currentPlanet }
                      : selectionLevel === 'COUNTRY' && activeCountrySummary
                        ? {
                            type: 'PAIS_VS_PAIS',
                            a: activeCountrySummary.codigo_pais,
                            b: activeCountrySummary.codigo_pais === 'CHN' ? 'COL' : 'CHN',
                            indicator: 'CO2_PER_CAPITA_T',
                          }
                        : {
                            type: 'PAIS_VS_PAIS',
                            a: 'COL',
                            b: 'CHN',
                            indicator: 'CO2_PER_CAPITA_T',
                          },
                  )
                }
                className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-amber-200"
              >
                <Scale className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span className="hidden sm:inline">Comparar</span>
              </button>

              <button
                type="button"
                aria-label="Explorar Easter Eggs científicos"
                onClick={() => openPanel('EASTER_EGGS')}
                title="Explorar Easter Eggs científicos"
                className="flex items-center gap-1 rounded-xl border border-purple-500/30 bg-purple-500/10 px-2 py-1.5 text-[11px] font-medium text-purple-200 transition hover:bg-purple-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Paneles modales/drawers bajo demanda con Suspense */}
      <Suspense fallback={null}>
        <AnimatePresence>
          {activePanel === 'DETAIL' && <RegionDetailDrawer />}
          {activePanel === 'TIMELINE' && <TimelineDrawer />}
          {activePanel === 'COMPARE' && <ComparatorModal />}
          {activePanel === 'SQL' && <SqlInspectorDrawer />}
          {activePanel === 'USER' && <DemoUserModal />}
          {activePanel === 'EASTER_EGGS' && <EasterEggsModal />}
        </AnimatePresence>
      </Suspense>
    </main>
  )
}

export default App
