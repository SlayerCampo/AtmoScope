import type { ApiEnvelope, SqlTelemetry } from '../src/types/api.js'
import { app } from './app.js'
import { pool } from './db.js'

interface TestSummaryRow {
  prueba: string
  status: number
  operation: string
  durationMs: number
  rowCount: number
  tables: string
}

const results: TestSummaryRow[] = []

async function callEndpoint(
  label: string,
  path: string,
  init?: RequestInit,
  expectedStatus: number | number[] = 200,
) {
  const res = await app.request(path, init)
  const expectedList = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus]
  const json = (await res.json()) as Partial<ApiEnvelope<unknown>> & { error?: string }

  if (!expectedList.includes(res.status)) {
    throw new Error(
      `Fallo en ${label} (${path}): esperado ${expectedList.join('/')}, recibido ${res.status} -> ${json.error || 'sin detalle'}`,
    )
  }

  const telemetry: SqlTelemetry | undefined = json.sqlTelemetry
  results.push({
    prueba: label,
    status: res.status,
    operation: telemetry?.operation ?? (res.status === 429 ? 'GUARD_429' : 'N/A'),
    durationMs: telemetry?.durationMs ?? 0,
    rowCount: telemetry?.rowCount ?? 0,
    tables: telemetry?.tables.join(', ') ?? '-',
  })

  return { status: res.status, json }
}

async function main() {
  try {
    console.log('=== Verificacion Fase 2 (Hono API + PostgreSQL 16 + sqlTelemetry) ===')

    await callEndpoint('GET /api/health', '/api/health')
    await callEndpoint('GET /api/catalogs', '/api/catalogs')
    await callEndpoint('GET /api/global/overview', '/api/global/overview?year=2022')
    await callEndpoint('GET /api/continents/SA', '/api/continents/SA')
    await callEndpoint('GET /api/countries', '/api/countries')

    const fra = await callEndpoint('GET /api/countries/FRA (fix -99)', '/api/countries/FRA')
    const fraData = fra.json.data as { pais?: { codigo_pais: string; nombre_geojson: string } }
    if (fraData?.pais?.codigo_pais !== 'FRA' || fraData?.pais?.nombre_geojson !== 'France') {
      throw new Error('Francia (FRA) no resolvio correctamente desde nombre_geojson.')
    }

    await callEndpoint('GET /api/countries/COL', '/api/countries/COL')
    await callEndpoint(
      'GET /api/compare (PAIS_VS_PAIS)',
      '/api/compare?type=PAIS_VS_PAIS&a=COL&b=CHN&indicator=CO2_PER_CAPITA_T&from=1990&to=2023',
    )
    await callEndpoint(
      'GET /api/compare (PLANETA_VS_PLANETA)',
      '/api/compare?type=PLANETA_VS_PLANETA&a=Earth&b=Venus',
    )
    await callEndpoint('GET /api/solar-system/Venus', '/api/solar-system/Venus')
    await callEndpoint('GET /api/easter-eggs', '/api/easter-eggs')
    await callEndpoint('GET /api/stations', '/api/stations')

    // Flujo DML controlado sobre usuario demo 5 (LauraCiudadana)
    await callEndpoint(
      'POST /api/users/5/subscriptions',
      '/api/users/5/subscriptions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_estacion: 'COLBOG001', notificaciones_activas: true }),
      },
      201,
    )
    await callEndpoint(
      'PATCH /api/users/5/subscriptions/COLBOG001',
      '/api/users/5/subscriptions/COLBOG001',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificaciones_activas: false }),
      },
      200,
    )
    await callEndpoint(
      'DELETE /api/users/5/subscriptions/COLBOG001',
      '/api/users/5/subscriptions/COLBOG001',
      { method: 'DELETE' },
      200,
    )
    await callEndpoint('POST /api/demo/reset', '/api/demo/reset', { method: 'POST' }, 200)

    // Sync en vivo con Open-Meteo + validacion de cooldown 429
    await callEndpoint(
      'POST /api/stations/COLBOG001/sync (live)',
      '/api/stations/COLBOG001/sync',
      { method: 'POST' },
      200,
    )
    await callEndpoint(
      'POST /api/stations/COLBOG001/sync (cooldown)',
      '/api/stations/COLBOG001/sync',
      { method: 'POST' },
      429,
    )

    // Consultas academicas insignia
    await callEndpoint('GET /api/academic/excedencias-oms', '/api/academic/queries/excedencias-oms')
    await callEndpoint(
      'GET /api/academic/auditoria-left-join',
      '/api/academic/queries/auditoria-usuarios-left-join',
    )
    await callEndpoint(
      'GET /api/academic/emergencia-having',
      '/api/academic/queries/emergencia-promedio-having?minAvg=35',
    )
    await callEndpoint(
      'GET /api/academic/continentes-ponderados',
      '/api/academic/queries/continentes-ponderados?year=2022',
    )
    await callEndpoint(
      'GET /api/academic/ranking-ventana',
      '/api/academic/queries/ranking-emisiones-ventana?year=2022',
    )

    console.table(results)
    console.log(`Total de pruebas superadas: ${results.length}/${results.length}`)
  } finally {
    await pool.end()
  }
}

main()
