import { Eye, MapPin, Orbit, Sparkles, Terminal, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { fetchEasterEggs } from '../services/apiClient'
import { useAppStore } from '../store/useAppStore'
import type { EasterEggItem } from '../types/api'

function EasterEggsModal() {
  const closePanels = useAppStore((state) => state.closePanels)
  const openPanel = useAppStore((state) => state.openPanel)
  const setViewMode = useAppStore((state) => state.setViewMode)
  const setCurrentPlanet = useAppStore((state) => state.setCurrentPlanet)
  const setFocusPoint = useAppStore((state) => state.setFocusPoint)

  const [eggs, setEggs] = useState<EasterEggItem[]>([])
  const [revealedIds, setRevealedIds] = useState<Set<number>>(new Set())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchEasterEggs()
      .then((list) => {
        if (active) setEggs(list)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleJumpToEgg = (egg: EasterEggItem) => {
    if (egg.ambito === 'ESPACIO' && egg.id_cuerpo) {
      setViewMode('3D')
      setCurrentPlanet(egg.id_cuerpo)
      closePanels()
      return
    }
    if (egg.latitud !== null && egg.longitud !== null) {
      setViewMode('2D')
      setFocusPoint({
        lat: egg.latitud,
        lng: egg.longitud,
        label: egg.titulo,
        subtitle: egg.dato_cientifico_real,
        zoom: 5,
      })
      closePanels()
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.96, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 16 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-x-2 bottom-2 top-16 z-50 mx-auto flex max-w-3xl flex-col overflow-hidden rounded-2xl border border-purple-500/30 bg-slate-950/95 text-slate-100 shadow-[0_0_50px_rgba(168,85,247,0.2)] backdrop-blur-xl sm:inset-x-6 sm:top-16 sm:bottom-6"
      aria-label="Explorador de Easter Eggs científicos"
    >
      <div className="flex items-center justify-between gap-2 border-b border-purple-500/20 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-purple-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Easter Eggs Científicos ({eggs.length})</h2>
            <p className="text-[11px] text-slate-400">
              Anomalías reales, hitos curiosos y rincones extremos almacenados en la tabla easter_egg
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openPanel('SQL')}
            title="Ver SQL de easter_egg"
            className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-1.5 text-cyan-300 hover:bg-cyan-500/20"
          >
            <Terminal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={closePanels}
            aria-label="Cerrar Easter Eggs"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <p className="py-10 text-center text-xs text-purple-300 animate-pulse">
            Buscando secretos en PostgreSQL...
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {eggs.map((egg) => {
              const revealed = revealedIds.has(egg.id_egg)
              return (
                <div
                  key={egg.id_egg}
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          egg.ambito === 'ESPACIO'
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                            : 'border-purple-400/40 bg-purple-500/15 text-purple-300'
                        }`}
                      >
                        {egg.ambito}
                        {egg.nombre_pais ? ` · ${egg.nombre_pais}` : egg.nombre_cuerpo ? ` · ${egg.nombre_cuerpo}` : ''}
                      </span>
                      {egg.anio_referencia && (
                        <span className="font-mono text-[10px] text-slate-500">
                          {egg.anio_referencia < 0
                            ? `${Math.abs(egg.anio_referencia / 1_000_000)}M a.C.`
                            : egg.anio_referencia}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2 text-sm font-bold text-white">
                      {revealed ? egg.titulo : `Secreto #${egg.id_egg} · Sin revelar`}
                    </h3>
                    <p className="mt-1 italic text-slate-400">Pista: {egg.pista_busqueda}</p>

                    {revealed && (
                      <div className="mt-2.5 space-y-1.5 rounded-lg border border-purple-500/20 bg-purple-950/20 p-2.5 text-slate-200">
                        <p>{egg.descripcion_secreta}</p>
                        <p className="text-[11px] text-cyan-200">{egg.dato_cientifico_real}</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleReveal(egg.id_egg)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-purple-400/40 bg-purple-500/15 py-1.5 font-semibold text-purple-200 transition hover:bg-purple-500/25"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {revealed ? 'Ocultar' : 'Revelar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleJumpToEgg(egg)}
                      className="flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1.5 font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
                    >
                      {egg.ambito === 'ESPACIO' ? (
                        <Orbit className="h-3.5 w-3.5" />
                      ) : (
                        <MapPin className="h-3.5 w-3.5" />
                      )}
                      Ir
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </motion.section>
  )
}

export default EasterEggsModal
