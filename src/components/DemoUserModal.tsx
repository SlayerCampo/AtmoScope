import {
  Bell,
  BellOff,
  ExternalLink,
  Plus,
  RotateCcw,
  Terminal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import { motion } from 'framer-motion'
import { useCallback, useEffect, useState } from 'react'
import {
  addUserSubscription,
  deleteUserComparison,
  fetchStations,
  fetchUserDashboard,
  removeUserSubscription,
  resetDemoState,
  toggleUserSubscription,
  type StationListItem,
} from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type { UserDashboardPayload } from '../types/api'

function DemoUserModal() {
  const catalogs = useAppStore((state) => state.catalogs)
  const activeDemoUserId = useAppStore((state) => state.activeDemoUserId)
  const setActiveDemoUserId = useAppStore((state) => state.setActiveDemoUserId)
  const closePanels = useAppStore((state) => state.closePanels)
  const openPanel = useAppStore((state) => state.openPanel)
  const openCompareWith = useAppStore((state) => state.openCompareWith)

  const [dashboard, setDashboard] = useState<UserDashboardPayload | null>(null)
  const [stations, setStations] = useState<StationListItem[]>([])
  const [selectedStation, setSelectedStation] = useState('COLBOG001')
  const [loadedUserId, setLoadedUserId] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loading = loadedUserId !== activeDemoUserId

  const refreshDashboard = useCallback(async (userId: number) => {
    try {
      const data = await fetchUserDashboard(userId)
      setDashboard(data)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error cargando perfil demo')
    } finally {
      setLoadedUserId(userId)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchUserDashboard(activeDemoUserId)
      .then((data) => {
        if (active) setDashboard(data)
      })
      .catch((err) => {
        if (active) {
          setFeedback(err instanceof Error ? err.message : 'Error cargando perfil demo')
        }
      })
      .finally(() => {
        if (active) setLoadedUserId(activeDemoUserId)
      })
    return () => {
      active = false
    }
  }, [activeDemoUserId])

  useEffect(() => {
    fetchStations()
      .then((list) => {
        setStations(list)
        if (list[0]) setSelectedStation(list[0].id_estacion)
      })
      .catch(() => {})
  }, [])

  const handleAddSubscription = async () => {
    setFeedback(null)
    try {
      await addUserSubscription(activeDemoUserId, selectedStation, true)
      setFeedback(`INSERT exitoso: estación ${selectedStation} vinculada a usuario_estacion.`)
      await refreshDashboard(activeDemoUserId)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo suscribir')
    }
  }

  const handleToggleNotif = async (stationId: string, nextVal: boolean) => {
    setFeedback(null)
    try {
      await toggleUserSubscription(activeDemoUserId, stationId, nextVal)
      setFeedback(`UPDATE exitoso: alertas de ${stationId} -> ${nextVal ? 'ACTIVAS' : 'PAUSADAS'}.`)
      await refreshDashboard(activeDemoUserId)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo actualizar')
    }
  }

  const handleRemoveSub = async (stationId: string) => {
    setFeedback(null)
    try {
      await removeUserSubscription(activeDemoUserId, stationId)
      setFeedback(`DELETE exitoso: suscripción ${stationId} eliminada.`)
      await refreshDashboard(activeDemoUserId)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo eliminar')
    }
  }

  const handleDeleteComp = async (compId: number) => {
    setFeedback(null)
    try {
      await deleteUserComparison(activeDemoUserId, compId)
      setFeedback(`DELETE exitoso: comparación #${compId} eliminada.`)
      await refreshDashboard(activeDemoUserId)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo eliminar comparación')
    }
  }

  const handleResetDemo = async () => {
    setFeedback(null)
    try {
      const res = await resetDemoState()
      setFeedback(
        `TRANSACTION COMMIT: estado demo restaurado (${res.restoredBaseSubscriptions} suscripciones base del Momento 2 intactas).`,
      )
      await refreshDashboard(activeDemoUserId)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error restaurando estado demo')
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.96, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 16 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-x-2 bottom-2 top-16 z-50 mx-auto flex max-w-3xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-slate-950/95 text-slate-100 shadow-[0_0_50px_rgba(6,182,212,0.2)] backdrop-blur-xl sm:inset-x-6 sm:top-16 sm:bottom-6"
      aria-label="Selector de Usuario Demo y DML en Vivo"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/20 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-emerald-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Simulador de Usuario Demo · DML Seguro</h2>
            <p className="text-[11px] text-slate-400">
              Demuestra INSERT, UPDATE, DELETE y TRANSACCIONES sin riesgo usando los 6 perfiles del Momento 2
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPanel('SQL')}
            title="Ver SQL ejecutado"
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-300 hover:bg-cyan-500/20"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar panel de usuario"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Selector de perfiles */}
      <div className="border-b border-slate-800 bg-slate-900/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(catalogs?.usuariosDemo ?? []).map((u) => (
              <button
                key={u.id_usuario}
                type="button"
                onClick={() => setActiveDemoUserId(u.id_usuario)}
                className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                  activeDemoUserId === u.id_usuario
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-950/70 text-slate-400 hover:text-white'
                }`}
              >
                <span className="font-semibold">{u.username}</span>{' '}
                <span className="font-mono text-[9px] uppercase opacity-80">[{u.rol}]</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Demo (COMMIT)
          </button>
        </div>

        {feedback && (
          <p className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-3 py-2 font-mono text-[11px] text-cyan-200">
            {feedback}
          </p>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {loading ? (
          <p className="py-10 text-center text-xs text-cyan-300 animate-pulse">
            Consultando dashboard de usuario...
          </p>
        ) : dashboard ? (
          <>
            {/* Suscripciones N:M */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Estaciones Suscritas ({dashboard.subscriptions.length}) · Tabla N:M usuario_estacion
                </h3>
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedStation}
                    onChange={(e) => setSelectedStation(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  >
                    {stations.map((s) => (
                      <option key={s.id_estacion} value={s.id_estacion}>
                        {s.id_estacion} · {s.nombre_estacion}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddSubscription}
                    className="flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    INSERT
                  </button>
                </div>
              </div>

              {dashboard.subscriptions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-500/30 bg-amber-950/15 p-3 text-xs text-amber-200">
                  Este usuario no tiene estaciones vinculadas (exactamente lo que demuestra el <code className="font-mono">LEFT JOIN</code> con valores <code className="font-mono">NULL</code> en la Consulta 4 del Momento 2).
                </div>
              ) : (
                <div className="space-y-2">
                  {dashboard.subscriptions.map((sub) => (
                    <div
                      key={sub.id_estacion}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {sub.nombre_estacion}{' '}
                          <span className="font-mono text-[10px] text-cyan-300">
                            ({sub.id_estacion})
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {sub.codigo_pais} · {sub.tipo_fuente}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleNotif(sub.id_estacion, !sub.notificaciones_activas)
                          }
                          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                            sub.notificaciones_activas
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-700 bg-slate-950 text-slate-400'
                          }`}
                        >
                          {sub.notificaciones_activas ? (
                            <Bell className="h-3 w-3" />
                          ) : (
                            <BellOff className="h-3 w-3" />
                          )}
                          UPDATE Alertas
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSub(sub.id_estacion)}
                          className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          DELETE
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Comparaciones Guardadas */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Comparaciones Guardadas ({dashboard.comparisons.length}) · comparacion_guardada
              </h3>
              {dashboard.comparisons.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-800 p-3 text-xs text-slate-500">
                  Sin comparaciones guardadas todavía. Abre el Comparador y pulsa "Guardar Comparación".
                </p>
              ) : (
                dashboard.comparisons.map((comp) => (
                  <div
                    key={comp.id_comparacion}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{comp.titulo_comparacion}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {comp.tipo_comparacion} · {comp.entidad_a} vs {comp.entidad_b}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openCompareWith({
                            type: comp.tipo_comparacion,
                            a: comp.entidad_a,
                            b: comp.entidad_b,
                            indicator: comp.codigo_indicador ?? 'CO2_PER_CAPITA_T',
                          })
                        }
                        className="flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Abrir
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteComp(comp.id_comparacion)}
                        className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : null}
      </div>
    </motion.section>
  )
}

export default DemoUserModal
