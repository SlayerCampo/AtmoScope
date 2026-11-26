import { BookmarkPlus, Check, Scale, Terminal, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchComparison, saveUserComparison } from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type { ComparisonPayload } from '../types/api'

const PLANET_OPTIONS = [
  { id: 'Sun', label: 'El Sol' },
  { id: 'Mercury', label: 'Mercurio' },
  { id: 'Venus', label: 'Venus' },
  { id: 'Earth', label: 'La Tierra' },
  { id: 'Mars', label: 'Marte' },
  { id: 'Jupiter', label: 'Júpiter' },
  { id: 'Saturn', label: 'Saturno' },
  { id: 'Uranus', label: 'Urano' },
  { id: 'Neptune', label: 'Neptuno' },
]

const YEAR_OPTIONS = [1960, 1970, 1980, 1990, 2000, 2010, 2015, 2020, 2022]

function ComparatorModal() {
  const closePanels = useAppStore((state) => state.closePanels)
  const openPanel = useAppStore((state) => state.openPanel)
  const catalogs = useAppStore((state) => state.catalogs)
  const countriesIndex = useAppStore((state) => state.countriesIndex)
  const comparePreset = useAppStore((state) => state.comparePreset)
  const activeDemoUserId = useAppStore((state) => state.activeDemoUserId)

  const [type, setType] = useState<ComparisonPayload['type']>(
    comparePreset?.type ?? 'PAIS_VS_PAIS',
  )
  const [entityA, setEntityA] = useState(comparePreset?.a ?? 'COL')
  const [entityB, setEntityB] = useState(comparePreset?.b ?? 'CHN')
  const [indicator, setIndicator] = useState(comparePreset?.indicator ?? 'CO2_PER_CAPITA_T')
  const [yearEntity, setYearEntity] = useState(comparePreset?.entity ?? 'COL')
  const [fromYear, setFromYear] = useState(1990)
  const [toYear, setToYear] = useState(2023)

  const [result, setResult] = useState<ComparisonPayload | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savedOk, setSavedOk] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const requestKey = `${type}:${entityA}:${entityB}:${indicator}:${fromYear}:${toYear}:${yearEntity}`
  const loading = loadedKey !== requestKey

  const countryIndicators = (catalogs?.indicadores ?? []).filter(
    (ind) => ind.regla_agregacion_continental !== 'SOLO_GLOBAL',
  )

  const handleSwitchType = (nextType: ComparisonPayload['type']) => {
    setType(nextType)
    setSavedOk(false)
    setSaveMessage(null)
    if (nextType === 'PAIS_VS_PAIS') {
      setEntityA('COL')
      setEntityB('CHN')
    } else if (nextType === 'CONTINENTE_VS_CONTINENTE') {
      setEntityA('SA')
      setEntityB('EU')
    } else if (nextType === 'ANIO_VS_ANIO') {
      setEntityA('1990')
      setEntityB('2022')
      setYearEntity('COL')
    } else {
      setEntityA('Earth')
      setEntityB('Venus')
    }
  }

  useEffect(() => {
    let active = true

    fetchComparison({
      type,
      a: entityA,
      b: entityB,
      indicator,
      from: fromYear,
      to: toYear,
      entity: type === 'ANIO_VS_ANIO' ? yearEntity : undefined,
    })
      .then((res) => {
        if (active) {
          setError(null)
          setResult(res)
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error comparando datos')
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })

    return () => {
      active = false
    }
  }, [requestKey, type, entityA, entityB, indicator, fromYear, toYear, yearEntity])

  const handleSave = async () => {
    if (!result) return
    setSaveMessage(null)
    try {
      const indRow = catalogs?.indicadores.find((i) => i.codigo_indicador === indicator)
      await saveUserComparison(activeDemoUserId, {
        titulo_comparacion: result.title,
        tipo_comparacion: type,
        entidad_a: entityA,
        entidad_b: entityB,
        id_indicador: type === 'PAIS_VS_PAIS' || type === 'CONTINENTE_VS_CONTINENTE' ? (indRow?.id_indicador ?? null) : null,
        anio_inicio: type === 'ANIO_VS_ANIO' ? Number(entityA) : fromYear,
        anio_fin: type === 'ANIO_VS_ANIO' ? Number(entityB) : toYear,
      })
      setSavedOk(true)
      setSaveMessage('Comparación guardada en PostgreSQL (INSERT en comparacion_guardada).')
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'No se pudo guardar comparación')
    }
  }

  const isLineSeries = type === 'PAIS_VS_PAIS' || type === 'CONTINENTE_VS_CONTINENTE'

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.96, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 16 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-x-2 bottom-2 top-16 z-50 mx-auto flex max-w-4xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/95 text-slate-100 shadow-[0_0_50px_rgba(6,182,212,0.22)] backdrop-blur-xl sm:inset-x-6 sm:top-16 sm:bottom-6"
      aria-label="Comparador climático multi-entidad"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-cyan-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Cruce y Comparador Interactivo de Datos</h2>
            <p className="text-[11px] text-slate-400">
              Consultas SQL relacionales en vivo sobre países, continentes ponderados, años y planetas
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPanel('SQL')}
            title="Ver consulta SQL de este cruce"
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-300 hover:bg-cyan-500/20"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar comparador"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="space-y-3 border-b border-slate-800 bg-slate-900/50 p-4">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['PAIS_VS_PAIS', 'País vs País'],
              ['CONTINENTE_VS_CONTINENTE', 'Continente vs Continente (VIEW)'],
              ['ANIO_VS_ANIO', 'Año vs Año'],
              ['PLANETA_VS_PLANETA', 'Planeta vs Planeta'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => handleSwitchType(val)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                type === val
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-950/70 text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {type === 'PAIS_VS_PAIS' && (
            <>
              <label className="text-[11px] text-slate-400">
                País A
                <select
                  value={entityA}
                  onChange={(e) => setEntityA(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {countriesIndex.map((c) => (
                    <option key={c.codigo_pais} value={c.codigo_pais}>
                      {c.nombre_pais} ({c.codigo_pais})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-slate-400">
                País B
                <select
                  value={entityB}
                  onChange={(e) => setEntityB(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {countriesIndex.map((c) => (
                    <option key={c.codigo_pais} value={c.codigo_pais}>
                      {c.nombre_pais} ({c.codigo_pais})
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {type === 'CONTINENTE_VS_CONTINENTE' && (
            <>
              <label className="text-[11px] text-slate-400">
                Continente A
                <select
                  value={entityA}
                  onChange={(e) => setEntityA(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {(catalogs?.continentes ?? []).map((ct) => (
                    <option key={ct.codigo_iso} value={ct.codigo_iso}>
                      {ct.nombre_continente} ({ct.codigo_iso})
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-slate-400">
                Continente B
                <select
                  value={entityB}
                  onChange={(e) => setEntityB(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {(catalogs?.continentes ?? []).map((ct) => (
                    <option key={ct.codigo_iso} value={ct.codigo_iso}>
                      {ct.nombre_continente} ({ct.codigo_iso})
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {type === 'ANIO_VS_ANIO' && (
            <>
              <label className="text-[11px] text-slate-400">
                Entidad (País o Global)
                <select
                  value={yearEntity}
                  onChange={(e) => setYearEntity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="GLOBAL">Planeta Tierra (GLOBAL)</option>
                  {countriesIndex.map((c) => (
                    <option key={c.codigo_pais} value={c.codigo_pais}>
                      {c.nombre_pais} ({c.codigo_pais})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-slate-400">
                  Año A
                  <select
                    value={entityA}
                    onChange={(e) => setEntityA(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                  >
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[11px] text-slate-400">
                  Año B
                  <select
                    value={entityB}
                    onChange={(e) => setEntityB(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
                  >
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}

          {type === 'PLANETA_VS_PLANETA' && (
            <>
              <label className="text-[11px] text-slate-400">
                Astro A
                <select
                  value={entityA}
                  onChange={(e) => setEntityA(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {PLANET_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] text-slate-400">
                Astro B
                <select
                  value={entityB}
                  onChange={(e) => setEntityB(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {PLANET_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {isLineSeries && (
            <>
              <label className="text-[11px] text-slate-400">
                Indicador Climático
                <select
                  value={indicator}
                  onChange={(e) => setIndicator(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  {countryIndicators.map((ind) => (
                    <option key={ind.codigo_indicador} value={ind.codigo_indicador}>
                      {ind.nombre_indicador} ({ind.unidad_medida})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-slate-400">
                  Desde
                  <input
                    type="number"
                    min={1960}
                    max={2024}
                    value={fromYear}
                    onChange={(e) => setFromYear(Number(e.target.value) || 1990)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-slate-400">
                  Hasta
                  <input
                    type="number"
                    min={1960}
                    max={2025}
                    value={toYear}
                    onChange={(e) => setToYear(Number(e.target.value) || 2023)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                  />
                </label>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Results & Chart */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {loading && (
          <p className="py-12 text-center text-xs text-cyan-300 animate-pulse">
            Ejecutando cruce relacional en PostgreSQL...
          </p>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {!loading && !error && result && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{result.title}</h3>
                <p className="text-xs text-slate-400">Unidad: {result.unit || 'N/A'}</p>
              </div>
              <button
                type="button"
                onClick={handleSave}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                {savedOk ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                {savedOk ? 'Guardada' : 'Guardar Comparación (INSERT)'}
              </button>
            </div>

            {saveMessage && (
              <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-200">
                {saveMessage}
              </p>
            )}

            <div className="h-72 w-full min-w-0 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <ResponsiveContainer width="100%" height="100%">
                {isLineSeries ? (
                  <LineChart data={result.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} width={52} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#0891b2',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="valueA"
                      name={result.entityA.label}
                      stroke="#22d3ee"
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="valueB"
                      name={result.entityB.label}
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                ) : (
                  <BarChart data={result.points}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} width={52} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#020617',
                        borderColor: '#0891b2',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="valueA" name={result.entityA.label} fill="#22d3ee" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="valueB" name={result.entityB.label} fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {result.planetDetails && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {[result.planetDetails.a, result.planetDetails.b].map((planet, idx) => (
                  <div
                    key={planet.id_cuerpo}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs space-y-2"
                  >
                    <p
                      className={`text-sm font-bold ${
                        idx === 0 ? 'text-cyan-300' : 'text-amber-300'
                      }`}
                    >
                      {planet.nombre_es} ({planet.temp_media_c} °C)
                    </p>
                    <p className="text-slate-300">
                      <strong className="text-slate-400">Atmósfera:</strong> {planet.composicion_atmosferica}
                    </p>
                    <p className="text-slate-300">
                      <strong className="text-slate-400">Clima:</strong> {planet.fenomeno_climatico_clave}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </motion.section>
  )
}

export default ComparatorModal
