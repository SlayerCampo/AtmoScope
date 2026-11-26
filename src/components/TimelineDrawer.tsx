import { ArrowRight, Clock, Globe2, MapPin, Terminal, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import {
  fetchContinentOverview,
  fetchCountryDetail,
  fetchGlobalOverview,
} from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type { HistoricalEventItem } from '../types/api'

function impactStyle(impact: HistoricalEventItem['tipo_impacto']) {
  if (impact === 'POSITIVO') {
    return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
  }
  if (impact === 'NEGATIVO') {
    return 'border-rose-400/40 bg-rose-500/15 text-rose-300'
  }
  return 'border-amber-400/40 bg-amber-500/15 text-amber-300'
}

function TimelineDrawer() {
  const selectionLevel = useAppStore((state) => state.selectionLevel)
  const selectedCountryCode = useAppStore((state) => state.selectedCountryCode)
  const selectedContinentKey = useAppStore((state) => state.selectedContinentKey)
  const selectedRegionData = useAppStore((state) => state.selectedRegionData)
  const eventFilter = useAppStore((state) => state.eventFilter)
  const setEventFilter = useAppStore((state) => state.setEventFilter)
  const closePanels = useAppStore((state) => state.closePanels)
  const openPanel = useAppStore((state) => state.openPanel)
  const setViewMode = useAppStore((state) => state.setViewMode)
  const setFocusPoint = useAppStore((state) => state.setFocusPoint)

  const hasRegionalContext = selectionLevel !== 'GLOBAL' && Boolean(selectedCountryCode || selectedContinentKey)
  const [scope, setScope] = useState<'REGION' | 'GLOBAL'>(hasRegionalContext ? 'REGION' : 'GLOBAL')
  const [events, setEvents] = useState<HistoricalEventItem[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [selectedEvent, setSelectedEvent] = useState<HistoricalEventItem | null>(null)

  const requestKey = `${scope}:${selectionLevel}:${selectedCountryCode ?? ''}:${selectedContinentKey ?? ''}:${selectedRegionData?.ADMIN ?? ''}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        if (scope === 'REGION' && selectionLevel === 'COUNTRY' && (selectedCountryCode || selectedRegionData?.ADMIN)) {
          const detail = await fetchCountryDetail(selectedCountryCode || selectedRegionData?.ADMIN || '')
          if (active) {
            if (detail.eventos.length > 0) {
              setEvents(detail.eventos)
              setSelectedEvent(detail.eventos[0])
            } else {
              const globalRes = await fetchGlobalOverview()
              if (active) {
                setEvents(globalRes.globalEvents)
                setSelectedEvent(globalRes.globalEvents[0] ?? null)
              }
            }
          }
        } else if (scope === 'REGION' && selectionLevel === 'CONTINENT' && selectedContinentKey) {
          const cont = await fetchContinentOverview(selectedContinentKey)
          if (active) {
            setEvents(cont.events)
            setSelectedEvent(cont.events[0] ?? null)
          }
        } else {
          const globalRes = await fetchGlobalOverview()
          if (active) {
            setEvents(globalRes.globalEvents)
            setSelectedEvent(globalRes.globalEvents[0] ?? null)
          }
        }
      } catch {
        if (active) setEvents([])
      } finally {
        if (active) setLoadedKey(requestKey)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [requestKey, scope, selectionLevel, selectedCountryCode, selectedContinentKey, selectedRegionData?.ADMIN])

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'ALL') return events
    return events.filter((e) => e.tipo_impacto === eventFilter)
  }, [events, eventFilter])

  const activeDetail = useMemo(() => {
    if (!selectedEvent) return filteredEvents[0] ?? null
    return filteredEvents.find((e) => e.id_evento === selectedEvent.id_evento) ?? filteredEvents[0] ?? null
  }, [filteredEvents, selectedEvent])

  return (
    <motion.section
      initial={{ y: '100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: '100%', opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 32 }}
      className="fixed inset-x-2 bottom-2 z-50 flex max-h-[82vh] flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/95 text-slate-100 shadow-[0_0_50px_rgba(6,182,212,0.18)] backdrop-blur-xl sm:inset-x-6 sm:bottom-4 lg:inset-x-12"
      aria-label="Línea de Tiempo Histórica Climática"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-cyan-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Línea de Tiempo Climática y Ambiental</h2>
            <p className="text-[11px] text-slate-400">
              Desastres, experimentos, descubrimientos y políticas que transformaron el planeta
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasRegionalContext && (
            <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setScope('REGION')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scope === 'REGION' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
                }`}
              >
                Región Actual
              </button>
              <button
                type="button"
                onClick={() => setScope('GLOBAL')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  scope === 'GLOBAL' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400'
                }`}
              >
                Hitos Globales
              </button>
            </div>
          )}

          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
            {(['ALL', 'POSITIVO', 'NEGATIVO', 'MIXTO'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setEventFilter(f)}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  eventFilter === f ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f === 'ALL' ? 'Todos' : f === 'POSITIVO' ? 'Positivos' : f === 'NEGATIVO' ? 'Negativos' : 'Mixtos'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openPanel('SQL')}
            title="Ver SQL del timeline"
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-300 hover:bg-cyan-500/20"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar timeline"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {loading ? (
          <p className="py-10 text-center text-xs text-cyan-300 animate-pulse">
            Cargando eventos históricos desde PostgreSQL...
          </p>
        ) : filteredEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-xs text-slate-400">
            <Globe2 className="h-6 w-6 text-slate-600" />
            <p>No hay eventos con el filtro seleccionado.</p>
          </div>
        ) : (
          <>
            {/* Riel cronologico horizontal */}
            <div className="flex gap-2.5 overflow-x-auto pb-2">
              {filteredEvents.map((ev) => {
                const isSelected = activeDetail?.id_evento === ev.id_evento
                return (
                  <button
                    key={ev.id_evento}
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className={`w-64 shrink-0 rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_20px_rgba(34,211,238,0.15)]'
                        : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-cyan-300">
                        {ev.anio_inicio}
                        {ev.anio_fin && ev.anio_fin !== ev.anio_inicio ? `–${ev.anio_fin}` : ''}
                      </span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${impactStyle(ev.tipo_impacto)}`}>
                        {ev.tipo_impacto}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-white">{ev.titulo}</p>
                    <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: ev.color_hex }}
                        />
                        {ev.nombre_categoria}
                      </span>
                      <span className="font-mono">Mag {ev.severidad_o_magnitud}/10</span>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Ficha detallada Antes vs Despues */}
            {activeDetail && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-300">
                        {activeDetail.anio_inicio}
                        {activeDetail.anio_fin ? ` – ${activeDetail.anio_fin}` : ''}
                      </span>
                      <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${impactStyle(activeDetail.tipo_impacto)}`}>
                        {activeDetail.tipo_impacto}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                        {activeDetail.ambito}
                        {activeDetail.nombre_zona ? ` · ${activeDetail.nombre_zona}` : ''}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-white">{activeDetail.titulo}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-300">
                      {activeDetail.resumen}
                    </p>
                  </div>

                  {activeDetail.latitud !== null && activeDetail.longitud !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('2D')
                        setFocusPoint({
                          lat: activeDetail.latitud!,
                          lng: activeDetail.longitud!,
                          label: `${activeDetail.anio_inicio} · ${activeDetail.titulo}`,
                          zoom: 6,
                        })
                        closePanels()
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Ubicar en Mapa 2D
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Estado Antes del Evento
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-200">
                      {activeDetail.estado_antes}
                    </p>
                  </div>
                  <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-3">
                    <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                      <ArrowRight className="h-3 w-3" />
                      Transformación / Después
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-100">
                      {activeDetail.estado_despues}
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-[10px] text-slate-500">
                  Fuente científica / histórica: {activeDetail.fuente_referencia}
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </motion.section>
  )
}

export default TimelineDrawer
