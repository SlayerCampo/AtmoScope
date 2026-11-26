import type { ApiEnvelope } from '../src/types/api.js'
import { app } from './app.js'
import { pool } from './db.js'

async function main() {
  try {
    const planets = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']
    const planetRows = []

    for (const p of planets) {
      const t0 = performance.now()
      const res = await app.request(`/api/solar-system/${p}`)
      const json = (await res.json()) as ApiEnvelope<{
        body: {
          nombre_es: string
          temp_media_c: number
          gravedad_ms2: number
          numero_lunas: number
          composicion_atmosferica: string
        }
        easterEggs: unknown[]
      }>
      if (res.status !== 200 || !json.data?.body?.composicion_atmosferica) {
        throw new Error(`Faltan datos para el astro ${p}`)
      }
      planetRows.push({
        astro: p,
        nombre: json.data.body.nombre_es,
        tempC: json.data.body.temp_media_c,
        gravedad: json.data.body.gravedad_ms2,
        lunas: json.data.body.numero_lunas,
        eggs: json.data.easterEggs.length,
        sampleRows: json.sqlTelemetry.sampleRows?.length ?? 0,
        ms: Number((performance.now() - t0).toFixed(1)),
      })
    }

    console.log('=== 1) Auditoria de los 9 Astros del Sistema Solar ===')
    console.table(planetRows)

    const endpoints = [
      '/api/health',
      '/api/catalogs',
      '/api/global/overview?year=2022',
      '/api/countries',
      '/api/countries/COL',
      '/api/countries/FRA',
      '/api/compare?type=PAIS_VS_PAIS&a=COL&b=CHN&indicator=CO2_PER_CAPITA_T',
      '/api/schema/tables',
      '/api/schema/browse/pais?limit=10&offset=0',
      '/api/schema/browse/cuerpo_celeste?limit=10&offset=0',
      '/api/schema/browse/vw_medicion_continente?limit=10&offset=0',
    ]

    const perfRows = []
    for (const ep of endpoints) {
      const t0 = performance.now()
      const res = await app.request(ep)
      const json = (await res.json()) as ApiEnvelope<unknown>
      if (res.status !== 200 || !json.ok) {
        throw new Error(`Error en ${ep}: status ${res.status}`)
      }
      perfRows.push({
        endpoint: ep,
        status: res.status,
        totalMs: Number((performance.now() - t0).toFixed(1)),
        sqlMs: json.sqlTelemetry.durationMs,
        sampleCols: json.sqlTelemetry.sampleColumns?.length ?? 0,
        sampleRows: json.sqlTelemetry.sampleRows?.length ?? 0,
        extraQ: json.extraQueries?.length ?? 0,
      })
    }

    console.log('=== 2) Benchmark de Endpoints + phpMyAdmin Schema Browser ===')
    console.table(perfRows)
  } finally {
    await pool.end()
  }
}

main()
