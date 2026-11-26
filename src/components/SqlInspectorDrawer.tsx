import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Database,
  KeyRound,
  Layers,
  Monitor,
  Play,
  Server,
  ShieldCheck,
  Table2,
  Terminal,
  Trash2,
  X,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import {
  browseSchemaObject,
  fetchSchemaTables,
  runAcademicQuery,
} from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type {
  AcademicQueryPayload,
  SchemaBrowsePayload,
  SchemaTableSummary,
  SqlOperationType,
  SqlTelemetry,
} from '../types/api'

type InspectorTab = 'LIVE' | 'PHPMYADMIN' | 'ACADEMIC' | 'SCHEMA'

interface SchemaNodeInfo {
  name: string
  group: string
  kind: 'TABLE' | 'VIEW'
  pk: string
  fks: string
  role: string
}

const SCHEMA_NODES: SchemaNodeInfo[] = [
  { name: 'continente', group: 'Geografía', kind: 'TABLE', pk: 'id_continente', fks: '—', role: '7 continentes alineados 1:1 con Natural Earth GeoJSON.' },
  { name: 'pais', group: 'Geografía', kind: 'TABLE', pk: 'codigo_pais (ISO3)', fks: 'id_continente', role: '207 países con población, área y fix ISO3 (-99).' },
  { name: 'ciudad_zona', group: 'Geografía', kind: 'TABLE', pk: 'id_zona', fks: 'codigo_pais', role: 'Capitales oficiales y hotspots ambientales críticos.' },
  { name: 'estacion', group: 'Calidad del Aire', kind: 'TABLE', pk: 'id_estacion', fks: 'codigo_pais, id_zona', role: 'Estaciones físicas, observatorios y puntos satelitales CAMS.' },
  { name: 'contaminante', group: 'Calidad del Aire', kind: 'TABLE', pk: 'id_contaminante', fks: '—', role: 'Catálogo normativo OMS (PM2.5, PM10, O3, NO2, SO2, CO).' },
  { name: 'registro_calidad', group: 'Calidad del Aire', kind: 'TABLE', pk: 'id_registro + UQ(est,cont,fecha)', fks: 'id_estacion, id_contaminante', role: 'Lecturas horarias con UNIQUE compuesto para ON CONFLICT UPSERT.' },
  { name: 'indicador_climatico', group: 'Series Climáticas 3FN', kind: 'TABLE', pk: 'id_indicador', fks: '—', role: 'Catálogo de 8 indicadores con regla de agregación ponderada.' },
  { name: 'medicion_pais', group: 'Series Climáticas 3FN', kind: 'TABLE', pk: '(codigo_pais, id_indicador, anio)', fks: 'codigo_pais, id_indicador', role: '67,521 filas históricas reales OWID y Banco Mundial en 3FN pura.' },
  { name: 'medicion_global', group: 'Series Climáticas 3FN', kind: 'TABLE', pk: '(id_indicador, anio)', fks: 'id_indicador', role: 'Series planetarias NASA GISTEMP, NOAA Mauna Loa CO2 y OWID World.' },
  { name: 'categoria_evento', group: 'Historia y Espacio', kind: 'TABLE', pk: 'id_categoria', fks: '—', role: 'Catálogo normalizado de categorías de eventos con color_hex.' },
  { name: 'evento_historico', group: 'Historia y Espacio', kind: 'TABLE', pk: 'id_evento', fks: 'codigo_pais?, id_zona?, id_categoria', role: '24 hitos positivos y negativos con estado antes/después y CHECK de ámbito.' },
  { name: 'cuerpo_celeste', group: 'Historia y Espacio', kind: 'TABLE', pk: 'id_cuerpo', fks: '—', role: 'Sol + 8 planetas con datos reales NASA Planetary Fact Sheet.' },
  { name: 'easter_egg', group: 'Historia y Espacio', kind: 'TABLE', pk: 'id_egg', fks: 'id_cuerpo?, codigo_pais?', role: '8 secretos científicos en Tierra y Sistema Solar.' },
  { name: 'usuario', group: 'Interacción Demo', kind: 'TABLE', pk: 'id_usuario', fks: '—', role: '6 perfiles demo del Momento 2 (ADMIN, INVESTIGADOR, ANALISTA, CIUDADANO).' },
  { name: 'usuario_estacion', group: 'Interacción Demo', kind: 'TABLE', pk: '(id_usuario, id_estacion)', fks: 'id_usuario, id_estacion', role: 'Tabla puente N:M de suscripciones y alertas por estación.' },
  { name: 'comparacion_guardada', group: 'Interacción Demo', kind: 'TABLE', pk: 'id_comparacion', fks: 'id_usuario, id_indicador?', role: 'Cruces guardados por usuarios en formato 100% atómico 3FN.' },
  { name: 'vw_medicion_continente', group: 'Vistas Analíticas', kind: 'VIEW', pk: 'Derivada', fks: 'medicion_pais + pais + continente + indicador', role: 'Calcula suma y promedios ponderados por población/área vía GROUP BY sin redundancia.' },
  { name: 'vw_ultimo_indicador_pais', group: 'Vistas Analíticas', kind: 'VIEW', pk: 'Derivada', fks: 'DISTINCT ON (codigo_pais, id_indicador)', role: 'Último valor disponible por país e indicador.' },
  { name: 'vw_excedencias_oms', group: 'Vistas Analíticas', kind: 'VIEW', pk: 'Derivada', fks: 'INNER JOIN 5 tablas', role: 'Mediciones que superan limite_peligroso_oms con cálculo de exceso.' },
  { name: 'vw_auditoria_usuarios_estaciones', group: 'Vistas Analíticas', kind: 'VIEW', pk: 'Derivada', fks: 'LEFT JOIN usuario -> usuario_estacion', role: 'Auditoría de adopción mostrando NULL en usuarios sin estaciones.' },
]

const ACADEMIC_PRESETS = [
  { slug: 'excedencias-oms', label: '1. Excedencias OMS', tag: 'INNER JOIN 5 Tablas' },
  { slug: 'auditoria-usuarios-left-join', label: '2. Auditoría Usuarios', tag: 'LEFT JOIN + NULLs' },
  { slug: 'emergencia-promedio-having', label: '3. Zonas Críticas', tag: 'GROUP BY + HAVING' },
  { slug: 'continentes-ponderados', label: '4. Continentes Ponderados', tag: 'VIEW + GROUP BY' },
  { slug: 'ranking-emisiones-ventana', label: '5. Top 3 por Continente', tag: 'RANK() OVER PARTITION' },
] as const

function opBadgeStyle(op: SqlOperationType) {
  switch (op) {
    case 'INSERT':
      return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
    case 'UPDATE':
      return 'border-amber-400/40 bg-amber-500/15 text-amber-300'
    case 'DELETE':
      return 'border-rose-400/40 bg-rose-500/15 text-rose-300'
    default:
      return 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300'
  }
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL'
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val)
  return str.length > 72 ? `${str.slice(0, 72)}…` : str
}

function SqlInspectorDrawer() {
  const closePanels = useAppStore((state) => state.closePanels)
  const sqlLog = useAppStore((state) => state.sqlLog)
  const activeSqlId = useAppStore((state) => state.activeSqlId)
  const setActiveSqlId = useAppStore((state) => state.setActiveSqlId)
  const clearSqlLog = useAppStore((state) => state.clearSqlLog)

  const [tab, setTab] = useState<InspectorTab>('LIVE')
  const [showParameterized, setShowParameterized] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [selectedSchemaNode, setSelectedSchemaNode] = useState<SchemaNodeInfo>(SCHEMA_NODES[16])

  // Estado pestaña Explorador phpMyAdmin
  const [schemaTables, setSchemaTables] = useState<SchemaTableSummary[]>([])
  const [selectedTable, setSelectedTable] = useState<string>('pais')
  const [browseSubTab, setBrowseSubTab] = useState<'BROWSE' | 'STRUCTURE'>('BROWSE')
  const [browseOffset, setBrowseOffset] = useState(0)
  const [browseData, setBrowseData] = useState<SchemaBrowsePayload | null>(null)
  const [loadedBrowseKey, setLoadedBrowseKey] = useState<string | null>(null)
  const [browseError, setBrowseError] = useState<string | null>(null)

  // Estado pestaña Consultas Insignia
  const [minAvg, setMinAvg] = useState(35)
  const [academicYear, setAcademicYear] = useState(2022)
  const [academicResult, setAcademicResult] = useState<AcademicQueryPayload | null>(null)
  const [academicLoading, setAcademicLoading] = useState(false)
  const [academicError, setAcademicError] = useState<string | null>(null)

  const browseRequestKey = `${selectedTable}:${browseOffset}`
  const browseLoading = tab === 'PHPMYADMIN' && loadedBrowseKey !== browseRequestKey

  // Cargar arbol de tablas al abrir pestaña phpMyAdmin
  useEffect(() => {
    if (tab !== 'PHPMYADMIN' || schemaTables.length > 0) return
    let active = true
    fetchSchemaTables()
      .then((list) => {
        if (active) setSchemaTables(list)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [tab, schemaTables.length])

  // Cargar Examinar + Estructura cuando cambia tabla o pagina en phpMyAdmin
  useEffect(() => {
    if (tab !== 'PHPMYADMIN') return
    let active = true
    browseSchemaObject(selectedTable, 20, browseOffset)
      .then((res) => {
        if (active) {
          setBrowseError(null)
          setBrowseData(res)
        }
      })
      .catch((err) => {
        if (active) {
          setBrowseError(err instanceof Error ? err.message : 'Error consultando tabla')
        }
      })
      .finally(() => {
        if (active) setLoadedBrowseKey(browseRequestKey)
      })
    return () => {
      active = false
    }
  }, [tab, selectedTable, browseOffset, browseRequestKey])

  const activeQuery: SqlTelemetry | null = useMemo(() => {
    if (sqlLog.length === 0) return null
    return sqlLog.find((q) => q.queryId === activeSqlId) ?? sqlLog[0]
  }, [sqlLog, activeSqlId])

  const highlightedTableSet = useMemo(() => {
    return new Set(activeQuery?.tables ?? [])
  }, [activeQuery])

  const schemaGroups = useMemo(() => {
    const map = new Map<string, SchemaNodeInfo[]>()
    for (const node of SCHEMA_NODES) {
      const list = map.get(node.group) ?? []
      list.push(node)
      map.set(node.group, list)
    }
    return Array.from(map.entries())
  }, [])

  const handleCopySql = (query: SqlTelemetry) => {
    const text = showParameterized ? query.sql : query.sqlInterpolated
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopiedId(query.queryId)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const handleRunPreset = async (slug: string) => {
    setAcademicLoading(true)
    setAcademicError(null)
    try {
      const params: Record<string, number> = {}
      if (slug === 'emergencia-promedio-having') params.minAvg = minAvg
      if (slug === 'continentes-ponderados' || slug === 'ranking-emisiones-ventana') {
        params.year = academicYear
      }
      const res = await runAcademicQuery(slug, params)
      setAcademicResult(res)
    } catch (err) {
      setAcademicError(err instanceof Error ? err.message : 'Error ejecutando consulta')
    } finally {
      setAcademicLoading(false)
    }
  }

  const jumpToPhpMyAdminTable = (tableName: string) => {
    const allowed = SCHEMA_NODES.some((n) => n.name === tableName)
    if (!allowed) return
    setSelectedTable(tableName)
    setBrowseOffset(0)
    setTab('PHPMYADMIN')
  }

  return (
    <motion.section
      role="dialog"
      aria-modal="true"
      aria-label="Consola Rayos-X SQL estilo phpMyAdmin"
      initial={{ y: '100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: '100%', opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 32 }}
      className="fixed inset-x-2 bottom-2 z-50 flex h-[86vh] max-h-[820px] flex-col overflow-hidden rounded-2xl border border-cyan-500/35 bg-slate-950/96 text-slate-100 shadow-[0_0_55px_rgba(6,182,212,0.22)] backdrop-blur-xl sm:inset-x-4 sm:bottom-3 lg:inset-x-8"
    >
      {/* Header estilo gestor de BD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-slate-900/95 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
            <Terminal className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-bold tracking-wide text-white">
              Rayos-X SQL · Consola Didáctica estilo phpMyAdmin
            </h2>
            <p className="text-[11px] text-slate-400">
              Traza en vivo: Frontend React ➔ Backend Hono /api ➔ PostgreSQL 16 (`atmoscope_db`)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-lg border border-slate-700/80 bg-slate-900 p-0.5 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setTab('LIVE')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'LIVE' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Flujo Vivo ({sqlLog.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('PHPMYADMIN')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'PHPMYADMIN'
                  ? 'bg-emerald-500/20 text-emerald-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Explorador phpMyAdmin
            </button>
            <button
              type="button"
              onClick={() => setTab('ACADEMIC')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'ACADEMIC'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              5 Consultas Insignia
            </button>
            <button
              type="button"
              onClick={() => setTab('SCHEMA')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === 'SCHEMA'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Mapa ER (16+4)
            </button>
          </div>

          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar Inspector SQL"
            className="rounded-lg border border-slate-700/80 p-1.5 text-slate-400 transition hover:border-cyan-500/40 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: FLUJO VIVO CON DIAGRAMA 3 CAPAS + TABLA RESULTADO PHPMYADMIN */}
      {tab === 'LIVE' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Lista izquierda de peticiones */}
          <div className="flex min-h-0 flex-col md:col-span-4 lg:col-span-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Consultas recientes
              </span>
              {sqlLog.length > 0 && (
                <button
                  type="button"
                  onClick={clearSqlLog}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Limpiar
                </button>
              )}
            </div>
            <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {sqlLog.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">
                  Interactúa con el globo, un país o un planeta para ver aquí el tráfico real Frontend ➔ Backend ➔ PostgreSQL.
                </p>
              ) : (
                sqlLog.map((q) => {
                  const selected = activeQuery?.queryId === q.queryId
                  return (
                    <button
                      key={q.queryId}
                      type="button"
                      onClick={() => setActiveSqlId(q.queryId)}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-cyan-400/60 bg-cyan-500/12'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${opBadgeStyle(
                            q.operation,
                          )}`}
                        >
                          {q.operation}
                        </span>
                        <span className="flex items-center gap-1 font-mono text-[10px] text-slate-400">
                          <Clock className="h-3 w-3 text-cyan-400" />
                          {q.durationMs} ms · {q.rowCount} f
                        </span>
                      </div>
                      <p className="mt-1.5 truncate font-mono text-[11px] text-slate-200">
                        {q.endpoint}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-400">
                        {q.tables.join(', ')}
                      </p>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Panel derecho: Diagrama de arquitectura + SQL + Tabla estilo phpMyAdmin */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 md:col-span-8 lg:col-span-9">
            {activeQuery ? (
              <div className="space-y-4">
                {/* Flujo Didactico de 3 Capas: Frontend -> Backend -> PostgreSQL -> Filas */}
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/75 p-3 sm:grid-cols-7 sm:items-center">
                  <div className="rounded-lg border border-blue-500/30 bg-blue-950/30 p-2 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-blue-300">
                      <Monitor className="h-3.5 w-3.5" />
                      1. Frontend React
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-200">
                      Solicita datos UI
                    </p>
                  </div>

                  <div className="hidden justify-center text-cyan-400 sm:flex">
                    <ArrowRight className="h-4 w-4" />
                  </div>

                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/30 p-2 sm:col-span-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-cyan-300">
                      <Server className="h-3.5 w-3.5" />
                      2. Backend Hono API
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-white" title={activeQuery.endpoint}>
                      {activeQuery.endpoint}
                    </p>
                  </div>

                  <div className="hidden justify-center text-emerald-400 sm:flex">
                    <ArrowRight className="h-4 w-4" />
                  </div>

                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-2 sm:col-span-1">
                    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-300">
                      <Database className="h-3.5 w-3.5" />
                      3. PG16
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-emerald-200">
                      {activeQuery.durationMs}ms · {activeQuery.rowCount}f
                    </p>
                  </div>
                </div>

                {/* Badges y botones */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${opBadgeStyle(
                        activeQuery.operation,
                      )}`}
                    >
                      {activeQuery.operation}
                    </span>
                    {activeQuery.badges.map((badge) => (
                      <span
                        key={badge}
                        className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-[10px] text-cyan-200"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowParameterized((v) => !v)}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-cyan-500/40 hover:text-cyan-200"
                    >
                      {showParameterized ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                          Parametrizado ($1)
                        </>
                      ) : (
                        <>
                          <Code2 className="h-3.5 w-3.5 text-cyan-400" />
                          Legible (Valores)
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopySql(activeQuery)}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-cyan-500/40 hover:text-white"
                    >
                      {copiedId === activeQuery.queryId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar SQL
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Explicacion pedagogica */}
                <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/25 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                    ¿Qué acaba de hacer el motor relacional?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">
                    {activeQuery.academicNote}
                  </p>
                </div>

                {/* Bloque SQL */}
                <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-400">
                    <span className="font-mono text-cyan-300">Sentencia SQL ejecutada en atmoscope_db</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeQuery.tables.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => jumpToPhpMyAdminTable(t)}
                          title="Abrir esta tabla en el Explorador phpMyAdmin"
                          className="flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <Table2 className="h-3 w-3" />
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <pre className="max-h-52 overflow-auto p-3 font-mono text-xs leading-relaxed text-cyan-200">
                    {showParameterized ? activeQuery.sql : activeQuery.sqlInterpolated}
                  </pre>
                  {showParameterized && activeQuery.params.length > 0 && (
                    <div className="border-t border-slate-800 bg-slate-900/50 px-3 py-2 font-mono text-[11px] text-emerald-300">
                      Parámetros seguros ($1..$n): {JSON.stringify(activeQuery.params)}
                    </div>
                  )}
                </div>

                {/* Tabla de Resultados Reales estilo phpMyAdmin */}
                {activeQuery.sampleColumns && activeQuery.sampleColumns.length > 0 && (
                  <div className="overflow-hidden rounded-xl border border-emerald-500/25 bg-slate-950">
                    <div className="flex items-center justify-between border-b border-slate-800 bg-emerald-950/25 px-3 py-2 text-[11px]">
                      <span className="font-semibold text-emerald-300">
                        Resultado devuelto por PostgreSQL (vista tipo phpMyAdmin)
                      </span>
                      <span className="font-mono text-slate-400">
                        Mostrando {activeQuery.sampleRows?.length ?? 0} de {activeQuery.rowCount} filas
                      </span>
                    </div>
                    <div className="max-h-56 overflow-auto">
                      <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                        <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-wider text-cyan-300">
                          <tr>
                            {activeQuery.sampleColumns.map((col) => (
                              <th key={col} className="whitespace-nowrap px-3 py-2 font-mono">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {(activeQuery.sampleRows ?? []).map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-900/60">
                              {activeQuery.sampleColumns!.map((col) => {
                                const val = row[col]
                                return (
                                  <td key={col} className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-slate-200">
                                    {val === null || val === undefined ? (
                                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                        NULL
                                      </span>
                                    ) : (
                                      formatCellValue(val)
                                    )}
                                  </td>
                                )
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                Selecciona una consulta de la lista para inspeccionar su flujo y resultados.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EXPLORADOR INTERACTIVO ESTILO PHPMYADMIN (ARBOL + EXAMINAR + ESTRUCTURA DDL) */}
      {tab === 'PHPMYADMIN' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-slate-800 md:grid-cols-12 md:divide-x md:divide-y-0">
          {/* Arbol izquierdo estilo phpMyAdmin */}
          <aside className="flex min-h-0 flex-col bg-slate-900/60 md:col-span-4 lg:col-span-3">
            <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2.5 text-xs font-bold text-emerald-300">
              <Database className="h-3.5 w-3.5" />
              <span>atmoscope_db (PostgreSQL 16)</span>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-2">
              {(schemaTables.length > 0
                ? schemaTables
                : SCHEMA_NODES.map((n) => ({ name: n.name, kind: n.kind, group: n.group, rowCount: 0 }))
              ).map((item) => {
                const isSelected = selectedTable === item.name
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => {
                      setSelectedTable(item.name)
                      setBrowseOffset(0)
                    }}
                    className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left font-mono text-[11px] transition ${
                      isSelected
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-transparent text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      {item.kind === 'VIEW' ? (
                        <Layers className="h-3 w-3 shrink-0 text-purple-400" />
                      ) : (
                        <Table2 className="h-3 w-3 shrink-0 text-cyan-400" />
                      )}
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      {item.rowCount.toLocaleString('es-CO')}
                    </span>
                  </button>
                )
              })}
            </div>
          </aside>

          {/* Area principal Examinar / Estructura */}
          <div className="flex min-h-0 flex-1 flex-col md:col-span-8 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/80 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  {browseData?.kind === 'VIEW' ? 'VISTA' : 'TABLA'}
                </span>
                <h3 className="font-mono text-sm font-bold text-white">{selectedTable}</h3>
                {browseData && (
                  <span className="text-xs text-slate-400">
                    ({browseData.totalRows.toLocaleString('es-CO')} filas totales)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setBrowseSubTab('BROWSE')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      browseSubTab === 'BROWSE'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Examinar (Filas)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowseSubTab('STRUCTURE')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      browseSubTab === 'STRUCTURE'
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Estructura (DDL)
                  </button>
                </div>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
              {browseLoading && (
                <p className="py-12 text-center text-xs text-cyan-300 animate-pulse">
                  Consultando {selectedTable} en PostgreSQL 16...
                </p>
              )}

              {!browseLoading && browseError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                  {browseError}
                </div>
              )}

              {!browseLoading && !browseError && browseData && browseSubTab === 'BROWSE' && (
                <div className="flex min-h-0 flex-1 flex-col gap-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono text-[11px] text-cyan-300">
                      SELECT * FROM &quot;{browseData.name}&quot; LIMIT {browseData.limit} OFFSET {browseData.offset};
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={browseOffset === 0}
                        onClick={() => setBrowseOffset((o) => Math.max(0, o - 20))}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-cyan-500/40 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Anterior
                      </button>
                      <button
                        type="button"
                        disabled={browseOffset + browseData.limit >= browseData.totalRows}
                        onClick={() => setBrowseOffset((o) => o + 20)}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300 hover:border-cyan-500/40 disabled:opacity-40"
                      >
                        Siguiente
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto rounded-xl border border-slate-800">
                    <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                      <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-wider text-emerald-300">
                        <tr>
                          {browseData.columns.map((col) => (
                            <th key={col.column_name} className="whitespace-nowrap px-3 py-2 font-mono">
                              {col.column_name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70 bg-slate-950/70">
                        {browseData.rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-900/60">
                            {browseData.columns.map((col) => {
                              const val = row[col.column_name]
                              return (
                                <td key={col.column_name} className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px]">
                                  {val === null || val === undefined ? (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                      NULL
                                    </span>
                                  ) : (
                                    formatCellValue(val)
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {!browseLoading && !browseError && browseData && browseSubTab === 'STRUCTURE' && (
                <div className="flex-1 overflow-auto rounded-xl border border-slate-800">
                  <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                    <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-wider text-cyan-300">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2 font-mono">Columna</th>
                        <th className="px-3 py-2 font-mono">Tipo PostgreSQL</th>
                        <th className="px-3 py-2">Nulo</th>
                        <th className="px-3 py-2 font-mono">Predeterminado</th>
                        <th className="px-3 py-2">Claves / Restricciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 bg-slate-950/70">
                      {browseData.columns.map((col, idx) => (
                        <tr key={col.column_name} className="hover:bg-slate-900/60">
                          <td className="px-3 py-2 font-mono text-slate-500">{idx + 1}</td>
                          <td className="px-3 py-2 font-mono font-bold text-white">{col.column_name}</td>
                          <td className="px-3 py-2 font-mono text-cyan-300">{col.data_type}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                col.is_nullable === 'YES'
                                  ? 'bg-slate-800 text-slate-300'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {col.is_nullable === 'YES' ? 'NULL' : 'NOT NULL'}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                            {col.column_default ?? '—'}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              {col.constraints.length === 0 ? (
                                <span className="text-slate-600">—</span>
                              ) : (
                                col.constraints.map((cst) => (
                                  <span
                                    key={cst}
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                      cst === 'PRIMARY KEY'
                                        ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                                        : cst === 'FOREIGN KEY'
                                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                                          : 'border-purple-400/50 bg-purple-500/15 text-purple-300'
                                    }`}
                                  >
                                    <KeyRound className="h-2.5 w-2.5" />
                                    {cst}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: 5 CONSULTAS INSIGNIA */}
      {tab === 'ACADEMIC' && (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="flex flex-wrap gap-2">
              {ACADEMIC_PRESETS.map((preset) => (
                <button
                  key={preset.slug}
                  type="button"
                  onClick={() => handleRunPreset(preset.slug)}
                  disabled={academicLoading}
                  className="flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-slate-950/90 px-3 py-2 text-left transition hover:border-cyan-400/60 hover:bg-cyan-500/10 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <div>
                    <p className="text-xs font-semibold text-white">{preset.label}</p>
                    <p className="font-mono text-[10px] text-cyan-300">{preset.tag}</p>
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-slate-300">
                <span>HAVING &gt;</span>
                <input
                  type="number"
                  value={minAvg}
                  onChange={(e) => setMinAvg(Number(e.target.value) || 0)}
                  className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-cyan-200"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Año:</span>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-cyan-200"
                >
                  {[2022, 2020, 2015, 2010, 2000, 1990].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {academicError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
              {academicError}
            </div>
          )}

          {academicLoading && (
            <p className="py-8 text-center text-xs text-cyan-300 animate-pulse">
              Ejecutando consulta real en PostgreSQL 16...
            </p>
          )}

          {!academicLoading && academicResult && (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">{academicResult.title}</h3>
                  <p className="text-xs text-slate-400">{academicResult.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('LIVE')}
                  className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                >
                  Ver flujo y SQL ejecutado
                </button>
              </div>

              <div className="overflow-auto rounded-xl border border-slate-800">
                <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                  <thead className="bg-slate-900/90 text-[11px] uppercase tracking-wider text-cyan-300">
                    <tr>
                      {academicResult.columns.map((col) => (
                        <th key={col} className="whitespace-nowrap px-3 py-2 font-mono">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 bg-slate-950/70">
                    {academicResult.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-900/60">
                        {academicResult.columns.map((col) => {
                          const val = row[col]
                          return (
                            <td key={col} className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px]">
                              {val === null || val === undefined ? (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                  NULL
                                </span>
                              ) : (
                                String(val)
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!academicLoading && !academicResult && (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-8 text-center">
              <Database className="h-8 w-8 text-cyan-400/60" />
              <p className="mt-2 text-xs text-slate-400">
                Pulsa cualquiera de las 5 consultas insignia arriba para ejecutarla en vivo y ver la tabla resultante.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: MAPA ER ACTIVO */}
      {tab === 'SCHEMA' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {schemaGroups.map(([groupName, nodes]) => (
              <div key={groupName} className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                  {groupName}
                </p>
                <div className="flex flex-wrap gap-2">
                  {nodes.map((node) => {
                    const isTouched = highlightedTableSet.has(node.name)
                    const isSelected = selectedSchemaNode.name === node.name
                    return (
                      <button
                        key={node.name}
                        type="button"
                        onClick={() => setSelectedSchemaNode(node)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                          isTouched
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                            : isSelected
                              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                              : 'border-slate-700/80 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isTouched
                              ? 'bg-emerald-400 animate-pulse'
                              : node.kind === 'VIEW'
                                ? 'bg-purple-400'
                                : 'bg-cyan-500/70'
                          }`}
                        />
                        {node.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-cyan-500/25 bg-slate-900/80 p-4 lg:col-span-4">
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
              {selectedSchemaNode.kind === 'VIEW' ? 'VISTA SQL' : 'TABLA 3FN'}
            </span>
            <h3 className="mt-2 font-mono text-base font-bold text-white">
              {selectedSchemaNode.name}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {selectedSchemaNode.role}
            </p>
            <dl className="mt-4 space-y-2 border-t border-slate-800 pt-3 text-xs">
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">Clave Primaria / Tipo</dt>
                <dd className="font-mono text-cyan-200">{selectedSchemaNode.pk}</dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wider text-slate-400">Llaves Foráneas / Fuente</dt>
                <dd className="font-mono text-emerald-300">{selectedSchemaNode.fks}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => jumpToPhpMyAdminTable(selectedSchemaNode.name)}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Table2 className="h-3.5 w-3.5" />
              Examinar filas y DDL en Explorador
            </button>
          </div>
        </div>
      )}
    </motion.section>
  )
}

export default SqlInspectorDrawer
