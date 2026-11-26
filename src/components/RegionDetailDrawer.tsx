import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Globe2,
  MapPin,
  Orbit,
  RefreshCw,
  Scale,
  Sparkles,
  Star,
  Terminal,
  X,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  addUserSubscription,
  ApiClientError,
  fetchCelestialBody,
  fetchContinentOverview,
  fetchCountryDetail,
  fetchGlobalOverview,
  fetchUserDashboard,
  removeUserSubscription,
  syncStationLive,
} from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type {
  CelestialBodyItem,
  ContinentOverviewPayload,
  CountryDetailPayload,
  EasterEggItem,
  GlobalOverviewPayload,
} from '../types/api'

function formatNumber(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`
  if (Math.abs(val) >= 10_000) return Math.round(val).toLocaleString('es-CO')
  return val.toLocaleString('es-CO', { maximumFractionDigits: digits })
}

function sourceLabel(tipo: string): { label: string; style: string } {
  if (tipo === 'ESTACION_FISICA') {
    return {
      label: 'Sensor Físico',
      style: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    }
  }
  if (tipo === 'OBSERVATORIO_ATMOSFERICO') {
    return {
      label: 'Observatorio Científico',
      style: 'border-purple-400/40 bg-purple-500/15 text-purple-300',
    }
  }
  return {
    label: 'Estimación Satelital CAMS',
    style: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  }
}

function RegionDetailDrawer() {
  const viewMode = useAppStore((state) => state.viewMode)
  const currentPlanet = useAppStore((state) => state.currentPlanet)
  const selectionLevel = useAppStore((state) => state.selectionLevel)
  const selectedCountryCode = useAppStore((state) => state.selectedCountryCode)
  const selectedContinentKey = useAppStore((state) => state.selectedContinentKey)
  const selectedRegionData = useAppStore((state) => state.selectedRegionData)
  const selectedYear = useAppStore((state) => state.selectedYear)
  const activeDemoUserId = useAppStore((state) => state.activeDemoUserId)

  const closePanels = useAppStore((state) => state.closePanels)
  const openPanel = useAppStore((state) => state.openPanel)
  const openCompareWith = useAppStore((state) => state.openCompareWith)
  const selectCountry = useAppStore((state) => state.selectCountry)
  const selectContinent = useAppStore((state) => state.selectContinent)
  const selectGlobal = useAppStore((state) => state.selectGlobal)
  const setViewMode = useAppStore((state) => state.setViewMode)
  const setFocusPoint = useAppStore((state) => state.setFocusPoint)

  const isPlanetMode = viewMode === '3D' && currentPlanet !== 'Earth'

  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const requestKey = `${isPlanetMode}:${currentPlanet}:${selectionLevel}:${selectedCountryCode ?? ''}:${selectedContinentKey ?? ''}:${selectedRegionData?.ADMIN ?? ''}:${selectedYear}`
  const loading = loadedKey !== requestKey

  const [globalData, setGlobalData] = useState<GlobalOverviewPayload | null>(null)
  const [continentData, setContinentData] = useState<ContinentOverviewPayload | null>(null)
  const [countryData, setCountryData] = useState<CountryDetailPayload | null>(null)
  const [planetData, setPlanetData] = useState<{
    body: CelestialBodyItem
    easterEggs: EasterEggItem[]
  } | null>(null)

  const [selectedIndicator, setSelectedIndicator] = useState('CO2_ANUAL_MT')
  const [globalChartCode, setGlobalChartCode] = useState('TEMP_ANOMALIA_GLOBAL_C')
  const [syncingStationId, setSyncingStationId] = useState<string | null>(null)
  const [stationMessage, setStationMessage] = useState<{
    stationId: string
    kind: 'ok' | 'warn' | 'err'
    text: string
  } | null>(null)
  const [subscribedStationIds, setSubscribedStationIds] = useState<Set<string>>(new Set())

  // Cargar suscripciones del usuario demo activo para saber que estaciones sigue
  useEffect(() => {
    let active = true
    fetchUserDashboard(activeDemoUserId)
      .then((dash) => {
        if (active) {
          setSubscribedStationIds(new Set(dash.subscriptions.map((s) => s.id_estacion)))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [activeDemoUserId])

  // Cargar datos reales segun el nivel activo
  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        if (isPlanetMode) {
          const res = await fetchCelestialBody(currentPlanet)
          if (active) {
            setError(null)
            setPlanetData(res)
          }
        } else if (selectionLevel === 'COUNTRY') {
          const key = selectedCountryCode || selectedRegionData?.ADMIN
          if (!key) {
            const res = await fetchGlobalOverview(selectedYear)
            if (active) {
              setError(null)
              setGlobalData(res)
            }
          } else {
            const res = await fetchCountryDetail(key)
            if (active) {
              setError(null)
              setCountryData(res)
            }
          }
        } else if (selectionLevel === 'CONTINENT' && selectedContinentKey) {
          const res = await fetchContinentOverview(selectedContinentKey)
          if (active) {
            setError(null)
            setContinentData(res)
          }
        } else {
          const res = await fetchGlobalOverview(selectedYear)
          if (active) {
            setError(null)
            setGlobalData(res)
          }
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Error cargando datos desde PostgreSQL')
        }
      } finally {
        if (active) setLoadedKey(requestKey)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [
    requestKey,
    isPlanetMode,
    currentPlanet,
    selectionLevel,
    selectedCountryCode,
    selectedContinentKey,
    selectedRegionData?.ADMIN,
    selectedYear,
  ])

  const countryChartSeries = useMemo(() => {
    if (!countryData) return []
    return countryData.seriesHistoricas
      .filter((s) => s.codigo_indicador === selectedIndicator)
      .map((s) => ({ anio: s.anio, valor: s.valor, unidad: s.unidad_medida }))
  }, [countryData, selectedIndicator])

  const globalChartSeries = useMemo(() => {
    if (!globalData) return []
    return globalData.globalSeries
      .filter((s) => s.codigo_indicador === globalChartCode)
      .map((s) => ({ anio: s.anio, valor: s.valor, unidad: s.unidad_medida }))
  }, [globalData, globalChartCode])

  const continentChartSeries = useMemo(() => {
    if (!continentData) return []
    return continentData.series
      .filter((s) => s.codigo_indicador === 'CO2_ANUAL_MT')
      .map((s) => ({ anio: s.anio, valor: s.valor_continental, unidad: s.unidad_medida }))
  }, [continentData])

  const handleSyncStation = async (stationId: string) => {
    setSyncingStationId(stationId)
    setStationMessage(null)
    try {
      const res = await syncStationLive(stationId)
      setStationMessage({
        stationId,
        kind: 'ok',
        text: `UPSERT exitoso: ${res.upsertedCount} lecturas CAMS actualizadas.`,
      })
      if (countryData) {
        const refreshed = await fetchCountryDetail(countryData.pais.codigo_pais)
        setCountryData(refreshed)
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        setStationMessage({
          stationId,
          kind: 'warn',
          text: err.message,
        })
      } else {
        setStationMessage({
          stationId,
          kind: 'err',
          text: err instanceof Error ? err.message : 'Error sincronizando estación',
        })
      }
    } finally {
      setSyncingStationId(null)
    }
  }

  const handleToggleFollowStation = async (stationId: string) => {
    const isFollowed = subscribedStationIds.has(stationId)
    try {
      if (isFollowed) {
        await removeUserSubscription(activeDemoUserId, stationId)
        setSubscribedStationIds((prev) => {
          const next = new Set(prev)
          next.delete(stationId)
          return next
        })
      } else {
        await addUserSubscription(activeDemoUserId, stationId, true)
        setSubscribedStationIds((prev) => new Set(prev).add(stationId))
      }
    } catch (err) {
      setStationMessage({
        stationId,
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo actualizar suscripción',
      })
    }
  }

  return (
    <motion.aside
      initial={{ x: '100%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '100%', opacity: 0 }}
      transition={{ type: 'spring', stiffness: 310, damping: 32 }}
      className="fixed inset-x-2 bottom-2 top-16 z-50 flex flex-col overflow-hidden rounded-2xl border border-cyan-500/25 bg-slate-950/95 text-slate-100 shadow-[0_0_45px_rgba(6,182,212,0.18)] backdrop-blur-xl sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-4 sm:w-[min(94vw,30rem)]"
      aria-label="Ficha climática y ambiental"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-cyan-500/20 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          {isPlanetMode ? (
            <Orbit className="h-4 w-4 shrink-0 text-amber-300" />
          ) : (
            <Globe2 className="h-4 w-4 shrink-0 text-cyan-400" />
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
              {isPlanetMode
                ? 'Telemetría del Sistema Solar'
                : selectionLevel === 'COUNTRY'
                  ? 'Ficha Nacional y Ambiental'
                  : selectionLevel === 'CONTINENT'
                    ? 'Agregación Continental Ponderada'
                    : 'Observatorio Planetario Global'}
            </p>
            <h2 className="truncate text-sm font-bold text-white">
              {isPlanetMode
                ? planetData?.body.nombre_es || currentPlanet
                : selectionLevel === 'COUNTRY'
                  ? countryData?.pais.nombre_pais || selectedRegionData?.ADMIN || 'País'
                  : selectionLevel === 'CONTINENT'
                    ? continentData?.continente.nombre_continente || selectedContinentKey || 'Continente'
                    : 'Planeta Tierra · Nivel Global'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPanel('SQL')}
            title="Ver SQL ejecutado"
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-300 transition hover:bg-cyan-500/20"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar ficha"
            className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 transition hover:border-cyan-500/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {loading && (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-cyan-300">
            <Activity className="h-6 w-6 animate-pulse" />
            <p className="text-xs tracking-wider">Consultando PostgreSQL 16...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* MODO PLANETA / SOL */}
        {!loading && !error && isPlanetMode && planetData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Temp. Media</p>
                <p className="mt-1 text-xl font-bold text-amber-300">
                  {planetData.body.temp_media_c} °C
                </p>
                <p className="text-[10px] text-slate-500">
                  Mín {planetData.body.temp_min_c ?? '—'}° · Máx {formatNumber(planetData.body.temp_max_c, 0)}°
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">Gravedad / Órbita</p>
                <p className="mt-1 text-xl font-bold text-cyan-300">
                  {planetData.body.gravedad_ms2} m/s²
                </p>
                <p className="text-[10px] text-slate-500">
                  {planetData.body.distancia_sol_ua} UA · {planetData.body.numero_lunas} lunas
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs space-y-2.5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                  Composición Atmosférica
                </p>
                <p className="mt-0.5 text-slate-200">{planetData.body.composicion_atmosferica}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Fenómeno Climático Clave
                </p>
                <p className="mt-0.5 text-slate-200">{planetData.body.fenomeno_climatico_clave}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Comparación con la Tierra
                </p>
                <p className="mt-0.5 text-slate-300">{planetData.body.comparacion_con_tierra}</p>
              </div>
            </div>

            {planetData.easterEggs.length > 0 && (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Easter Egg Detectado en {planetData.body.nombre_es}
                </p>
                {planetData.easterEggs.map((egg) => (
                  <div
                    key={egg.id_egg}
                    className="rounded-xl border border-purple-500/30 bg-purple-950/20 p-3 text-xs"
                  >
                    <p className="font-bold text-purple-200">{egg.titulo}</p>
                    <p className="mt-1 text-slate-300">{egg.dato_cientifico_real}</p>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                openCompareWith({
                  type: 'PLANETA_VS_PLANETA',
                  a: 'Earth',
                  b: planetData.body.id_cuerpo === 'Earth' ? 'Venus' : planetData.body.id_cuerpo,
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <Scale className="h-4 w-4" />
              Comparar {planetData.body.nombre_es} vs La Tierra
            </button>
          </div>
        )}

        {/* MODO GLOBAL */}
        {!loading && !error && !isPlanetMode && selectionLevel === 'GLOBAL' && globalData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {globalData.globalLatest.map((item) => (
                <div
                  key={item.id_indicador}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                >
                  <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {item.nombre_indicador}
                  </p>
                  <p className="mt-1 text-lg font-bold text-cyan-200">
                    {formatNumber(item.valor, 2)}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      {item.unidad_medida}
                    </span>
                  </p>
                  <p className="text-[10px] text-slate-500">Último dato: {item.anio}</p>
                </div>
              ))}
            </div>

            {/* Grafica historica global */}
            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">Tendencia Planetaria Real</p>
                <select
                  value={globalChartCode}
                  onChange={(e) => setGlobalChartCode(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-cyan-200"
                >
                  <option value="TEMP_ANOMALIA_GLOBAL_C">Anomalía Térmica NASA (°C)</option>
                  <option value="CO2_ATMOSFERICO_PPM">CO₂ Mauna Loa NOAA (ppm)</option>
                  <option value="CO2_ANUAL_MT">CO₂ Global OWID (Mt)</option>
                </select>
              </div>
              <div className="h-48 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={globalChartSeries}>
                    <defs>
                      <linearGradient id="globalGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="anio" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={10} width={44} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#0891b2',
                        fontSize: '11px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="valor"
                      stroke="#22d3ee"
                      fill="url(#globalGrad)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Vista continental ponderada */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-white">
                  Continentes Ponderados ({globalData.latestYear})
                </p>
                <span className="font-mono text-[10px] text-emerald-300">
                  vw_medicion_continente
                </span>
              </div>
              <div className="space-y-1.5">
                {globalData.continentalSummary
                  .filter((r) => r.codigo_indicador === 'CO2_ANUAL_MT')
                  .map((row) => (
                    <button
                      key={row.id_continente}
                      type="button"
                      onClick={() => selectContinent(row.continente_geojson)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-left text-xs transition hover:border-cyan-500/40 hover:bg-cyan-500/10"
                    >
                      <div>
                        <p className="font-semibold text-white">{row.nombre_continente}</p>
                        <p className="text-[10px] text-slate-400">
                          {row.paises_con_datos} países · {row.regla_agregacion_continental}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-cyan-300">
                        <span>{formatNumber(row.valor_continental, 1)} Mt</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </div>
                    </button>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openPanel('TIMELINE')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/15 py-2.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <Clock className="h-3.5 w-3.5" />
                Hitos Globales ({globalData.globalEvents.length})
              </button>
              <button
                type="button"
                onClick={() => openPanel('EASTER_EGGS')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/15 py-2.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Easter Eggs (8)
              </button>
            </div>
          </div>
        )}

        {/* MODO CONTINENTE */}
        {!loading && !error && !isPlanetMode && selectionLevel === 'CONTINENT' && continentData && (
          <div className="space-y-4">
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-3 text-xs leading-relaxed text-slate-200">
              {continentData.continente.descripcion_climatica}
            </div>

            <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-white">Emisiones CO₂ Continentales (SUMA)</p>
                <span className="font-mono text-[10px] text-emerald-300">GROUP BY View</span>
              </div>
              <div className="h-44 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={continentChartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="anio" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={10} width={48} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#0891b2',
                        fontSize: '11px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="valor"
                      stroke="#34d399"
                      fill="#10b98133"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <p className="mb-2 text-xs font-bold text-white">Top Emisores del Continente</p>
              <div className="space-y-1.5">
                {continentData.topCountries
                  .filter((r) => r.codigo_indicador === 'CO2_ANUAL_MT')
                  .slice(0, 6)
                  .map((item) => (
                    <button
                      key={item.codigo_pais}
                      type="button"
                      onClick={() => {
                        selectCountry(item.codigo_pais)
                        setViewMode('2D')
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs transition hover:border-cyan-500/40"
                    >
                      <span className="font-medium text-white">
                        {item.nombre_pais}{' '}
                        <span className="font-mono text-[10px] text-slate-500">
                          ({item.codigo_pais})
                        </span>
                      </span>
                      <span className="font-mono text-cyan-300">
                        {formatNumber(item.ultimo_valor, 1)} {item.unidad_medida}
                      </span>
                    </button>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  openCompareWith({
                    type: 'CONTINENTE_VS_CONTINENTE',
                    a: continentData.continente.codigo_iso,
                    b: continentData.continente.codigo_iso === 'EU' ? 'SA' : 'EU',
                    indicator: 'CO2_PER_CAPITA_T',
                  })
                }
                className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/15 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Scale className="h-3.5 w-3.5" />
                Comparar Continente
              </button>
              <button
                type="button"
                onClick={selectGlobal}
                className="rounded-xl border border-slate-700 bg-slate-900 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/40"
              >
                Ver Nivel Global
              </button>
            </div>
          </div>
        )}

        {/* MODO PAIS */}
        {!loading && !error && !isPlanetMode && selectionLevel === 'COUNTRY' && countryData && (
          <div className="space-y-4">
            {/* Subcabecera pais */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                    {countryData.pais.codigo_pais}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectContinent(countryData.pais.continente_geojson)}
                    className="text-xs font-medium text-cyan-400 underline-offset-2 hover:underline"
                  >
                    {countryData.pais.nombre_continente}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Población: <strong className="text-slate-200">{formatNumber(countryData.pais.poblacion, 0)}</strong> · Área:{' '}
                  <strong className="text-slate-200">{formatNumber(countryData.pais.area_km2, 0)} km²</strong>
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => openPanel('TIMELINE')}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
                >
                  Timeline ({countryData.eventos.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openCompareWith({
                      type: 'PAIS_VS_PAIS',
                      a: countryData.pais.codigo_pais,
                      b: countryData.pais.codigo_pais === 'CHN' ? 'COL' : 'CHN',
                      indicator: 'CO2_PER_CAPITA_T',
                    })
                  }
                  className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  Comparar
                </button>
              </div>
            </div>

            {/* KPIs recientes */}
            <div className="grid grid-cols-2 gap-2">
              {countryData.indicadoresActuales.map((ind) => (
                <button
                  key={ind.id_indicador}
                  type="button"
                  onClick={() => setSelectedIndicator(ind.codigo_indicador)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    selectedIndicator === ind.codigo_indicador
                      ? 'border-cyan-400/60 bg-cyan-500/10'
                      : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                  }`}
                >
                  <p className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                    {ind.nombre_indicador}
                  </p>
                  <p className="mt-1 text-base font-bold text-white">
                    {formatNumber(ind.ultimo_valor, 2)}{' '}
                    <span className="text-[10px] font-normal text-cyan-300">{ind.unidad_medida}</span>
                  </p>
                  <p className="text-[10px] text-slate-500">Año {ind.ultimo_anio}</p>
                </button>
              ))}
            </div>

            {/* Serie historica del indicador elegido */}
            {countryChartSeries.length > 0 && (
              <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-white">Serie Histórica ({selectedIndicator})</p>
                  <span className="font-mono text-[10px] text-slate-400">
                    {countryChartSeries[0].anio} – {countryChartSeries[countryChartSeries.length - 1].anio}
                  </span>
                </div>
                <div className="h-44 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={countryChartSeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="anio" stroke="#64748b" fontSize={10} />
                      <YAxis stroke="#64748b" fontSize={10} width={44} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#020617',
                          borderColor: '#0891b2',
                          fontSize: '11px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="valor"
                        stroke="#22d3ee"
                        fill="#22d3ee33"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Capitales y Hotspots */}
            {countryData.zonas.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  Capital y Zonas Clave ({countryData.zonas.length})
                </p>
                {countryData.zonas.map((z) => (
                  <div
                    key={z.id_zona}
                    className="flex items-start justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-white">{z.nombre_zona}</span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-cyan-300">
                          {z.es_capital ? 'Capital' : z.tipo_zona.replace('_', ' ')}
                        </span>
                      </div>
                      {z.descripcion && <p className="mt-1 text-[11px] text-slate-400">{z.descripcion}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('2D')
                        setFocusPoint({
                          lat: z.latitud,
                          lng: z.longitud,
                          label: z.nombre_zona,
                          subtitle: z.clima_predominante ?? undefined,
                          zoom: 7,
                        })
                        closePanels()
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[10px] font-medium text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <MapPin className="h-3 w-3" />
                      Ubicar
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Estaciones y Puntos de Monitoreo + Sync Open-Meteo UPSERT */}
            {countryData.estaciones.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Monitoreo Atmosférico y Sync DML en Vivo
                </p>
                {countryData.estaciones.map((st) => {
                  const badge = sourceLabel(st.tipo_fuente)
                  const isFollowed = subscribedStationIds.has(st.id_estacion)
                  return (
                    <div
                      key={st.id_estacion}
                      className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/75 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-white">{st.nombre_estacion}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] text-slate-400">{st.id_estacion}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${badge.style}`}>
                              {badge.label}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleFollowStation(st.id_estacion)}
                            title={isFollowed ? 'Dejar de seguir (DELETE)' : 'Seguir estación (INSERT)'}
                            className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${
                              isFollowed
                                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                                : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-amber-400/40'
                            }`}
                          >
                            <Star className={`h-3 w-3 ${isFollowed ? 'fill-amber-300' : ''}`} />
                            {isFollowed ? 'Siguiendo' : 'Seguir'}
                          </button>
                          {st.es_sincronizable_live && (
                            <button
                              type="button"
                              disabled={syncingStationId === st.id_estacion}
                              onClick={() => handleSyncStation(st.id_estacion)}
                              className="flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${syncingStationId === st.id_estacion ? 'animate-spin' : ''}`}
                              />
                              Sync Live
                            </button>
                          )}
                        </div>
                      </div>

                      {stationMessage?.stationId === st.id_estacion && (
                        <div
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                            stationMessage.kind === 'ok'
                              ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                              : stationMessage.kind === 'warn'
                                ? 'border-amber-500/30 bg-amber-950/30 text-amber-200'
                                : 'border-rose-500/30 bg-rose-950/30 text-rose-200'
                          }`}
                        >
                          {stationMessage.text}
                        </div>
                      )}

                      {st.lecturas.length > 0 && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {st.lecturas.map((r) => (
                            <div
                              key={r.id_contaminante}
                              className={`rounded-lg border p-2 ${
                                r.excede_oms
                                  ? 'border-rose-500/40 bg-rose-950/30'
                                  : 'border-slate-800 bg-slate-950/70'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] font-bold text-slate-300">
                                  {r.nombre_contaminante}
                                </span>
                                {r.excede_oms && <AlertTriangle className="h-3 w-3 text-rose-400" />}
                              </div>
                              <p className="mt-0.5 font-mono text-xs font-bold text-white">
                                {r.valor_medido}
                              </p>
                              <p className="text-[9px] text-slate-500">
                                OMS ≤ {r.limite_peligroso_oms}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.aside>
  )
}

export default RegionDetailDrawer
