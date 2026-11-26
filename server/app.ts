import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type {
  AcademicQueryPayload,
  CatalogsPayload,
  CelestialBodyItem,
  CityZoneItem,
  ComparisonPayload,
  ContinentCatalogItem,
  ContinentOverviewPayload,
  ContinentalSummaryRow,
  CountryDetailPayload,
  CountrySummaryItem,
  DemoUserItem,
  EasterEggItem,
  EventCategoryCatalogItem,
  GlobalOverviewPayload,
  GlobalSeriesPoint,
  HealthStatus,
  HistoricalEventItem,
  IndicatorCatalogItem,
  PollutantCatalogItem,
  SchemaBrowsePayload,
  SchemaColumnInfo,
  SchemaTableSummary,
  StationReadingItem,
  StationWithReadings,
  UserDashboardPayload,
} from '../src/types/api.js'
import { pool, QueryTracker } from './db.js'

const SYNC_COOLDOWN_MS = 60_000
const lastSyncByStation = new Map<string, number>()

const POLLUTANT_IDS_BY_METRIC: Record<string, number> = {
  pm2_5: 1,
  pm10: 2,
  ozone: 3,
  nitrogen_dioxide: 4,
  sulphur_dioxide: 5,
  carbon_monoxide: 6,
}

export const app = new Hono().basePath('/api')

app.use('*', cors())

app.onError((err, c) => {
  console.error('[AtmoScope API Error]', err)
  return c.json(
    {
      ok: false,
      error: err instanceof Error ? err.message : 'Error interno del servidor',
    },
    500,
  )
})

// 1. Salud del sistema y conteos de base de datos
app.get('/health', async (c) => {
  const tracker = new QueryTracker()
  const rows = await tracker.track<{
    postgres_version: string
    database_name: string
    paises: number
    mediciones_pais: number
    mediciones_global: number
    eventos_historicos: number
    registros_calidad: number
    estaciones: number
  }>({
    endpoint: 'GET /api/health',
    operation: 'SELECT',
    badges: ['AGGREGATION_WEIGHTED'],
    tables: [
      'pais',
      'medicion_pais',
      'medicion_global',
      'evento_historico',
      'registro_calidad',
      'estacion',
    ],
    academicNote:
      'Verifica conectividad activa con PostgreSQL 16 y resume mediante subconsultas escalares el volumen actual de registros.',
    sql: `
SELECT
  split_part(version(), ' ', 1) || ' ' || split_part(version(), ' ', 2) AS postgres_version,
  current_database() AS database_name,
  (SELECT COUNT(*) FROM pais) AS paises,
  (SELECT COUNT(*) FROM medicion_pais) AS mediciones_pais,
  (SELECT COUNT(*) FROM medicion_global) AS mediciones_global,
  (SELECT COUNT(*) FROM evento_historico) AS eventos_historicos,
  (SELECT COUNT(*) FROM registro_calidad) AS registros_calidad,
  (SELECT COUNT(*) FROM estacion) AS estaciones
`,
  })

  const row = rows[0]
  const data: HealthStatus = {
    status: 'ok',
    postgresVersion: row.postgres_version,
    databaseName: row.database_name,
    counts: {
      paises: row.paises,
      medicionesPais: row.mediciones_pais,
      medicionesGlobal: row.mediciones_global,
      eventosHistoricos: row.eventos_historicos,
      registrosCalidad: row.registros_calidad,
      estaciones: row.estaciones,
    },
  }

  return c.json(tracker.envelope(data))
})

// 2. Catalogos maestros del modelo 3FN
app.get('/catalogs', async (c) => {
  const tracker = new QueryTracker()

  const [continentes, indicadores, contaminantes, categoriasEvento, usuariosDemo] =
    await Promise.all([
      tracker.track<ContinentCatalogItem>({
        endpoint: 'GET /api/catalogs',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['continente'],
        academicNote: 'Consulta catálogo maestro de continentes ordenado por clave primaria.',
        sql: `SELECT id_continente, codigo_iso, nombre_continente, nombre_geojson, descripcion_climatica FROM continente ORDER BY id_continente ASC`,
      }),
      tracker.track<IndicatorCatalogItem>({
        endpoint: 'GET /api/catalogs',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['indicador_climatico'],
        academicNote: 'Obtiene indicadores climáticos y su regla de agregación continental.',
        sql: `SELECT id_indicador, codigo_indicador, nombre_indicador, unidad_medida, regla_agregacion_continental, fuente_oficial, descripcion FROM indicador_climatico ORDER BY id_indicador ASC`,
      }),
      tracker.track<PollutantCatalogItem>({
        endpoint: 'GET /api/catalogs',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['contaminante'],
        academicNote: 'Carga catálogo normativo de contaminantes con umbrales OMS.',
        sql: `SELECT id_contaminante, codigo_contaminante, nombre_contaminante, unidad_medida, limite_peligroso_oms, descripcion_salud FROM contaminante ORDER BY id_contaminante ASC`,
      }),
      tracker.track<EventCategoryCatalogItem>({
        endpoint: 'GET /api/catalogs',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['categoria_evento'],
        academicNote: 'Consulta categorías normalizadas para la línea de tiempo histórica.',
        sql: `SELECT id_categoria, codigo_categoria, nombre_categoria, color_hex FROM categoria_evento ORDER BY id_categoria ASC`,
      }),
      tracker.track<DemoUserItem>({
        endpoint: 'GET /api/catalogs',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['usuario'],
        academicNote: 'Lista los perfiles de demostración habilitados para pruebas DML seguras.',
        sql: `SELECT id_usuario, username, email, rol, fecha_creacion::text FROM usuario WHERE es_usuario_demo = TRUE ORDER BY id_usuario ASC`,
      }),
    ])

  const data: CatalogsPayload = {
    continentes,
    indicadores,
    contaminantes,
    categoriasEvento,
    usuariosDemo,
  }
  return c.json(tracker.envelope(data))
})

// 3. Vista general planetaria (Global + Vista Continental Ponderada + Hitos Globales)
app.get('/global/overview', async (c) => {
  const tracker = new QueryTracker()
  const rawYear = Number(c.req.query('year'))
  const targetYear = Number.isInteger(rawYear) && rawYear >= 1960 && rawYear <= 2026 ? rawYear : 2022

  const globalLatest = await tracker.track<GlobalSeriesPoint>({
    endpoint: 'GET /api/global/overview',
    operation: 'SELECT',
    badges: ['DISTINCT_ON', 'INNER_JOIN'],
    tables: ['medicion_global', 'indicador_climatico'],
    academicNote:
      'Usa DISTINCT ON (id_indicador) con INNER JOIN a indicador_climatico para extraer la última lectura global real de NASA GISTEMP, NOAA Mauna Loa, OWID y Banco Mundial.',
    sql: `
SELECT DISTINCT ON (mg.id_indicador)
  ic.id_indicador,
  ic.codigo_indicador,
  ic.nombre_indicador,
  ic.unidad_medida,
  mg.anio,
  mg.valor
FROM medicion_global mg
INNER JOIN indicador_climatico ic ON mg.id_indicador = ic.id_indicador
ORDER BY mg.id_indicador, mg.anio DESC
`,
  })

  const continentalSummary = await tracker.track<ContinentalSummaryRow>({
    endpoint: 'GET /api/global/overview',
    operation: 'SELECT',
    badges: ['DDL_VIEW', 'GROUP_BY', 'AGGREGATION_WEIGHTED'],
    tables: ['vw_medicion_continente', 'medicion_pais', 'pais', 'continente', 'indicador_climatico'],
    academicNote:
      'Consulta la vista vw_medicion_continente que calcula dinámicamente sumas y promedios ponderados por población o área mediante GROUP BY (sin redundancia en 3FN).',
    sql: `
SELECT
  id_continente,
  codigo_continente,
  nombre_continente,
  continente_geojson,
  id_indicador,
  codigo_indicador,
  nombre_indicador,
  unidad_medida,
  regla_agregacion_continental,
  anio,
  valor_continental,
  paises_con_datos
FROM vw_medicion_continente
WHERE anio = $1
ORDER BY codigo_indicador ASC, valor_continental DESC
`,
    params: [targetYear],
  })

  const globalSeries = await tracker.track<GlobalSeriesPoint>({
    endpoint: 'GET /api/global/overview',
    operation: 'SELECT',
    badges: ['INNER_JOIN', 'WHERE_FILTER'],
    tables: ['medicion_global', 'indicador_climatico'],
    academicNote:
      'Recupera la serie histórica global desde 1960 para anomalía térmica, CO2 en ppm y emisiones mundiales.',
    sql: `
SELECT
  ic.id_indicador,
  ic.codigo_indicador,
  ic.nombre_indicador,
  ic.unidad_medida,
  mg.anio,
  mg.valor
FROM medicion_global mg
INNER JOIN indicador_climatico ic ON mg.id_indicador = ic.id_indicador
WHERE mg.anio >= 1960
  AND ic.codigo_indicador IN ('TEMP_ANOMALIA_GLOBAL_C', 'CO2_ATMOSFERICO_PPM', 'CO2_ANUAL_MT')
ORDER BY ic.id_indicador ASC, mg.anio ASC
`,
  })

  const globalEvents = await tracker.track<HistoricalEventItem>({
    endpoint: 'GET /api/global/overview',
    operation: 'SELECT',
    badges: ['INNER_JOIN', 'WHERE_FILTER'],
    tables: ['evento_historico', 'categoria_evento'],
    academicNote:
      'Filtra hitos históricos de ámbito GLOBAL unidos a su catálogo de categoría.',
    sql: `
SELECT
  eh.id_evento, eh.slug, eh.ambito, eh.codigo_pais, eh.id_zona,
  eh.id_categoria, ce.codigo_categoria, ce.nombre_categoria, ce.color_hex,
  eh.tipo_impacto, eh.anio_inicio, eh.anio_fin, eh.titulo, eh.resumen,
  eh.estado_antes, eh.estado_despues, eh.severidad_o_magnitud,
  eh.latitud, eh.longitud, eh.fuente_referencia
FROM evento_historico eh
INNER JOIN categoria_evento ce ON eh.id_categoria = ce.id_categoria
WHERE eh.ambito = 'GLOBAL'
ORDER BY eh.anio_inicio ASC
`,
  })

  const data: GlobalOverviewPayload = {
    latestYear: targetYear,
    globalLatest,
    globalSeries,
    continentalSummary,
    globalEvents,
  }
  return c.json(tracker.envelope(data))
})

// 4. Detalle por continente
app.get('/continents/:key', async (c) => {
  const tracker = new QueryTracker()
  const rawKey = decodeURIComponent(c.req.param('key')).trim()
  const numericId = /^\d+$/.test(rawKey) ? Number(rawKey) : -1

  const contRows = await tracker.track<ContinentCatalogItem>({
    endpoint: 'GET /api/continents/:key',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['continente'],
    academicNote: 'Resuelve un continente por ID, código ISO o nombre oficial del GeoJSON.',
    sql: `
SELECT id_continente, codigo_iso, nombre_continente, nombre_geojson, descripcion_climatica
FROM continente
WHERE id_continente = $1
   OR UPPER(codigo_iso) = UPPER($2)
   OR LOWER(nombre_geojson) = LOWER($2)
   OR LOWER(nombre_continente) = LOWER($2)
LIMIT 1
`,
    params: [numericId, rawKey],
  })

  if (contRows.length === 0) {
    return c.json({ ok: false, error: `Continente no encontrado: ${rawKey}` }, 404)
  }

  const continente = contRows[0]

  const [series, topCountries, events] = await Promise.all([
    tracker.track<ContinentalSummaryRow>({
      endpoint: 'GET /api/continents/:key',
      operation: 'SELECT',
      badges: ['DDL_VIEW', 'GROUP_BY', 'AGGREGATION_WEIGHTED'],
      tables: ['vw_medicion_continente'],
      academicNote:
        'Extrae series históricas continentales calculadas desde la vista ponderada vw_medicion_continente.',
      sql: `
SELECT
  id_continente, codigo_continente, nombre_continente, continente_geojson,
  id_indicador, codigo_indicador, nombre_indicador, unidad_medida,
  regla_agregacion_continental, anio, valor_continental, paises_con_datos
FROM vw_medicion_continente
WHERE id_continente = $1 AND anio >= 1990
ORDER BY codigo_indicador ASC, anio ASC
`,
      params: [continente.id_continente],
    }),
    tracker.track<{
      codigo_pais: string
      nombre_pais: string
      codigo_indicador: string
      ultimo_anio: number
      ultimo_valor: number
      unidad_medida: string
    }>({
      endpoint: 'GET /api/continents/:key',
      operation: 'SELECT',
      badges: ['DDL_VIEW', 'WHERE_FILTER'],
      tables: ['vw_ultimo_indicador_pais'],
      academicNote: 'Obtiene el ranking de países emisores del continente usando vw_ultimo_indicador_pais.',
      sql: `
SELECT codigo_pais, nombre_pais, codigo_indicador, ultimo_anio, ultimo_valor, unidad_medida
FROM vw_ultimo_indicador_pais
WHERE id_continente = $1
  AND codigo_indicador IN ('CO2_ANUAL_MT', 'CO2_PER_CAPITA_T', 'ENERGIA_RENOVABLE_PCT')
ORDER BY codigo_indicador ASC, ultimo_valor DESC
`,
      params: [continente.id_continente],
    }),
    tracker.track<HistoricalEventItem>({
      endpoint: 'GET /api/continents/:key',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'LEFT_JOIN', 'WHERE_FILTER'],
      tables: ['evento_historico', 'pais', 'categoria_evento', 'ciudad_zona'],
      academicNote: 'Combina eventos históricos de los países pertenecientes al continente seleccionado.',
      sql: `
SELECT
  eh.id_evento, eh.slug, eh.ambito, eh.codigo_pais, p.nombre_pais,
  eh.id_zona, cz.nombre_zona, eh.id_categoria, ce.codigo_categoria,
  ce.nombre_categoria, ce.color_hex, eh.tipo_impacto, eh.anio_inicio,
  eh.anio_fin, eh.titulo, eh.resumen, eh.estado_antes, eh.estado_despues,
  eh.severidad_o_magnitud, eh.latitud, eh.longitud, eh.fuente_referencia
FROM evento_historico eh
INNER JOIN pais p ON eh.codigo_pais = p.codigo_pais
INNER JOIN categoria_evento ce ON eh.id_categoria = ce.id_categoria
LEFT JOIN ciudad_zona cz ON eh.id_zona = cz.id_zona
WHERE p.id_continente = $1
ORDER BY eh.anio_inicio ASC
`,
      params: [continente.id_continente],
    }),
  ])

  const data: ContinentOverviewPayload = {
    continente,
    series,
    topCountries,
    events,
  }
  return c.json(tracker.envelope(data))
})

// 5. Indice de paises para mapa 3D/2D y buscador
app.get('/countries', async (c) => {
  const tracker = new QueryTracker()
  const rows = await tracker.track<CountrySummaryItem>({
    endpoint: 'GET /api/countries',
    operation: 'SELECT',
    badges: ['INNER_JOIN', 'LEFT_JOIN', 'DDL_VIEW'],
    tables: ['pais', 'continente', 'ciudad_zona', 'vw_ultimo_indicador_pais'],
    academicNote:
      'Construye el índice maestro de los 207 países cruzando continente, capital y sus últimos indicadores de CO2.',
    sql: `
SELECT
  p.codigo_pais,
  p.codigo_iso2,
  p.nombre_pais,
  p.nombre_geojson,
  c.id_continente,
  c.nombre_continente,
  c.nombre_geojson AS continente_geojson,
  cz.nombre_zona AS capital,
  p.poblacion,
  p.area_km2,
  p.es_pais_prioritario,
  co2.ultimo_valor AS co2_anual_mt,
  co2pc.ultimo_valor AS co2_per_capita_t,
  co2.ultimo_anio AS ultimo_anio_co2
FROM pais p
INNER JOIN continente c ON p.id_continente = c.id_continente
LEFT JOIN LATERAL (
  SELECT nombre_zona
  FROM ciudad_zona
  WHERE codigo_pais = p.codigo_pais AND es_capital = TRUE
  ORDER BY id_zona ASC
  LIMIT 1
) cz ON TRUE
LEFT JOIN vw_ultimo_indicador_pais co2
  ON co2.codigo_pais = p.codigo_pais AND co2.codigo_indicador = 'CO2_ANUAL_MT'
LEFT JOIN vw_ultimo_indicador_pais co2pc
  ON co2pc.codigo_pais = p.codigo_pais AND co2pc.codigo_indicador = 'CO2_PER_CAPITA_T'
ORDER BY p.nombre_pais ASC
`,
  })

  return c.json(tracker.envelope(rows))
})

// 6. Ficha completa de un pais (por codigo ISO3 o nombre_geojson)
app.get('/countries/:key', async (c) => {
  const tracker = new QueryTracker()
  const rawKey = decodeURIComponent(c.req.param('key')).trim()

  const paisRows = await tracker.track<CountryDetailPayload['pais']>({
    endpoint: 'GET /api/countries/:key',
    operation: 'SELECT',
    badges: ['INNER_JOIN', 'WHERE_FILTER'],
    tables: ['pais', 'continente'],
    academicNote:
      'Resuelve el país por código ISO alfa-3 (incluyendo Francia FRA y Noruega NOR corregidos) o nombre GeoJSON.',
    sql: `
SELECT
  p.codigo_pais, p.codigo_iso2, p.nombre_pais, p.nombre_geojson,
  c.id_continente, c.nombre_continente, c.nombre_geojson AS continente_geojson,
  p.subregion, p.latitud_centro, p.longitud_centro, p.poblacion,
  p.area_km2, p.es_pais_prioritario
FROM pais p
INNER JOIN continente c ON p.id_continente = c.id_continente
WHERE UPPER(p.codigo_pais) = UPPER($1)
   OR LOWER(COALESCE(p.nombre_geojson, '')) = LOWER($1)
   OR LOWER(p.nombre_pais) = LOWER($1)
LIMIT 1
`,
    params: [rawKey],
  })

  if (paisRows.length === 0) {
    return c.json({ ok: false, error: `País no encontrado: ${rawKey}` }, 404)
  }

  const pais = paisRows[0]

  const [zonas, indicadoresActuales, seriesHistoricas, eventos, stationsRaw, latestReadingsRaw] =
    await Promise.all([
      tracker.track<CityZoneItem>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['ciudad_zona'],
        academicNote: 'Obtiene capital oficial y hotspots ambientales estratégicos del país.',
        sql: `
SELECT id_zona, codigo_pais, nombre_zona, tipo_zona, es_capital, latitud, longitud, poblacion_aprox, clima_predominante, descripcion
FROM ciudad_zona
WHERE codigo_pais = $1
ORDER BY es_capital DESC, nombre_zona ASC
`,
        params: [pais.codigo_pais],
      }),
      tracker.track<CountryDetailPayload['indicadoresActuales'][number]>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['DDL_VIEW', 'WHERE_FILTER'],
        tables: ['vw_ultimo_indicador_pais'],
        academicNote: 'Lee la foto más reciente de cada indicador nacional desde vw_ultimo_indicador_pais.',
        sql: `
SELECT id_indicador, codigo_indicador, nombre_indicador, unidad_medida, ultimo_anio, ultimo_valor
FROM vw_ultimo_indicador_pais
WHERE codigo_pais = $1
ORDER BY id_indicador ASC
`,
        params: [pais.codigo_pais],
      }),
      tracker.track<CountryDetailPayload['seriesHistoricas'][number]>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['INNER_JOIN', 'WHERE_FILTER'],
        tables: ['medicion_pais', 'indicador_climatico'],
        academicNote: 'Extrae series históricas completas desde medicion_pais unida a indicador_climatico.',
        sql: `
SELECT ic.id_indicador, ic.codigo_indicador, ic.nombre_indicador, ic.unidad_medida, mp.anio, mp.valor
FROM medicion_pais mp
INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
WHERE mp.codigo_pais = $1
ORDER BY ic.id_indicador ASC, mp.anio ASC
`,
        params: [pais.codigo_pais],
      }),
      tracker.track<HistoricalEventItem>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['INNER_JOIN', 'LEFT_JOIN', 'WHERE_FILTER'],
        tables: ['evento_historico', 'categoria_evento', 'ciudad_zona'],
        academicNote: 'Construye la línea de tiempo nacional/zonal con LEFT JOIN a ciudad_zona.',
        sql: `
SELECT
  eh.id_evento, eh.slug, eh.ambito, eh.codigo_pais, eh.id_zona,
  cz.nombre_zona, eh.id_categoria, ce.codigo_categoria,
  ce.nombre_categoria, ce.color_hex, eh.tipo_impacto, eh.anio_inicio,
  eh.anio_fin, eh.titulo, eh.resumen, eh.estado_antes, eh.estado_despues,
  eh.severidad_o_magnitud, eh.latitud, eh.longitud, eh.fuente_referencia
FROM evento_historico eh
INNER JOIN categoria_evento ce ON eh.id_categoria = ce.id_categoria
LEFT JOIN ciudad_zona cz ON eh.id_zona = cz.id_zona
WHERE eh.codigo_pais = $1
ORDER BY eh.anio_inicio ASC
`,
        params: [pais.codigo_pais],
      }),
      tracker.track<Omit<StationWithReadings, 'lecturas'>>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['WHERE_FILTER'],
        tables: ['estacion'],
        academicNote: 'Lista las estaciones y puntos de monitoreo satelital CAMS ubicados en el país.',
        sql: `
SELECT id_estacion, nombre_estacion, codigo_pais, id_zona, latitud, longitud, tipo_fuente, estado_operativo, es_sincronizable_live
FROM estacion
WHERE codigo_pais = $1
ORDER BY id_estacion ASC
`,
        params: [pais.codigo_pais],
      }),
      tracker.track<StationReadingItem & { id_estacion: string }>({
        endpoint: 'GET /api/countries/:key',
        operation: 'SELECT',
        badges: ['DISTINCT_ON', 'INNER_JOIN', 'WHERE_FILTER'],
        tables: ['registro_calidad', 'estacion', 'contaminante'],
        academicNote:
          'Obtiene la lectura más reciente por estación y contaminante calculando en SQL si supera el límite OMS.',
        sql: `
SELECT DISTINCT ON (rc.id_estacion, rc.id_contaminante)
  rc.id_estacion,
  c.id_contaminante,
  c.codigo_contaminante,
  c.nombre_contaminante,
  c.unidad_medida,
  c.limite_peligroso_oms,
  rc.valor_medido,
  rc.fecha_hora::text,
  rc.origen_registro,
  (rc.valor_medido > c.limite_peligroso_oms) AS excede_oms
FROM registro_calidad rc
INNER JOIN estacion e ON rc.id_estacion = e.id_estacion
INNER JOIN contaminante c ON rc.id_contaminante = c.id_contaminante
WHERE e.codigo_pais = $1
ORDER BY rc.id_estacion, rc.id_contaminante, rc.fecha_hora DESC
`,
        params: [pais.codigo_pais],
      }),
    ])

  const readingsByStation = new Map<string, StationReadingItem[]>()
  for (const r of latestReadingsRaw) {
    const list = readingsByStation.get(r.id_estacion) ?? []
    list.push({
      id_contaminante: r.id_contaminante,
      codigo_contaminante: r.codigo_contaminante,
      nombre_contaminante: r.nombre_contaminante,
      unidad_medida: r.unidad_medida,
      limite_peligroso_oms: r.limite_peligroso_oms,
      valor_medido: r.valor_medido,
      fecha_hora: r.fecha_hora,
      origen_registro: r.origen_registro,
      excede_oms: r.excede_oms,
    })
    readingsByStation.set(r.id_estacion, list)
  }

  const estaciones: StationWithReadings[] = stationsRaw.map((st) => ({
    ...st,
    lecturas: readingsByStation.get(st.id_estacion) ?? [],
  }))

  const data: CountryDetailPayload = {
    pais,
    zonas,
    indicadoresActuales,
    seriesHistoricas,
    eventos,
    estaciones,
  }
  return c.json(tracker.envelope(data))
})

// 7. Modulo de cruce y comparacion multi-entidad
app.get('/compare', async (c) => {
  const tracker = new QueryTracker()
  const type = (c.req.query('type') || 'PAIS_VS_PAIS') as ComparisonPayload['type']
  const a = (c.req.query('a') || 'COL').trim()
  const b = (c.req.query('b') || 'CHN').trim()
  const indicatorCode = (c.req.query('indicator') || 'CO2_PER_CAPITA_T').trim()
  const fromYear = Number(c.req.query('from') || 1990)
  const toYear = Number(c.req.query('to') || 2023)

  if (type === 'PLANETA_VS_PLANETA') {
    const rows = await tracker.track<CelestialBodyItem>({
      endpoint: 'GET /api/compare',
      operation: 'SELECT',
      badges: ['WHERE_FILTER'],
      tables: ['cuerpo_celeste'],
      academicNote: 'Compara parámetros atmosféricos y térmicos reales entre dos astros en cuerpo_celeste.',
      sql: `
SELECT id_cuerpo, nombre_es, orden_solar, tipo_cuerpo, temp_media_c, temp_min_c, temp_max_c,
       gravedad_ms2, distancia_sol_ua, periodo_orbital_dias, numero_lunas, tiene_anillos,
       composicion_atmosferica, fenomeno_climatico_clave, comparacion_con_tierra
FROM cuerpo_celeste
WHERE id_cuerpo IN ($1, $2)
ORDER BY orden_solar ASC
`,
      params: [a, b],
    })

    const itemA = rows.find((r) => r.id_cuerpo.toLowerCase() === a.toLowerCase())
    const itemB = rows.find((r) => r.id_cuerpo.toLowerCase() === b.toLowerCase())
    if (!itemA || !itemB) {
      return c.json({ ok: false, error: 'Alguno de los astros solicitados no existe.' }, 404)
    }

    const data: ComparisonPayload = {
      type,
      title: `${itemA.nombre_es} vs ${itemB.nombre_es}`,
      unit: 'Múltiples unidades',
      entityA: { id: itemA.id_cuerpo, label: itemA.nombre_es },
      entityB: { id: itemB.id_cuerpo, label: itemB.nombre_es },
      points: [
        { label: 'Temp. Media (°C)', valueA: itemA.temp_media_c, valueB: itemB.temp_media_c, unit: '°C' },
        { label: 'Gravedad (m/s²)', valueA: itemA.gravedad_ms2, valueB: itemB.gravedad_ms2, unit: 'm/s²' },
        { label: 'Distancia Sol (UA)', valueA: itemA.distancia_sol_ua, valueB: itemB.distancia_sol_ua, unit: 'UA' },
        { label: 'Lunas conocidas', valueA: itemA.numero_lunas, valueB: itemB.numero_lunas, unit: 'lunas' },
      ],
      planetDetails: { a: itemA, b: itemB },
    }
    return c.json(tracker.envelope(data))
  }

  if (type === 'CONTINENTE_VS_CONTINENTE') {
    const rows = await tracker.track<{
      anio: number
      codigo_continente: string
      nombre_continente: string
      nombre_indicador: string
      unidad_medida: string
      valor_continental: number
    }>({
      endpoint: 'GET /api/compare',
      operation: 'SELECT',
      badges: ['DDL_VIEW', 'GROUP_BY', 'AGGREGATION_WEIGHTED'],
      tables: ['vw_medicion_continente'],
      academicNote:
        'Cruza dos continentes en el tiempo consultando la vista ponderada vw_medicion_continente.',
      sql: `
SELECT anio, codigo_continente, nombre_continente, nombre_indicador, unidad_medida, valor_continental
FROM vw_medicion_continente
WHERE codigo_continente IN (UPPER($1), UPPER($2))
  AND codigo_indicador = UPPER($3)
  AND anio BETWEEN $4 AND $5
ORDER BY anio ASC
`,
      params: [a, b, indicatorCode, fromYear, toYear],
    })

    const byYear = new Map<number, { valueA: number | null; valueB: number | null }>()
    let labelA = a.toUpperCase()
    let labelB = b.toUpperCase()
    let unit = ''
    let indicatorName = indicatorCode

    for (const r of rows) {
      unit = r.unidad_medida
      indicatorName = r.nombre_indicador
      const entry = byYear.get(r.anio) ?? { valueA: null, valueB: null }
      if (r.codigo_continente === a.toUpperCase()) {
        labelA = r.nombre_continente
        entry.valueA = r.valor_continental
      }
      if (r.codigo_continente === b.toUpperCase()) {
        labelB = r.nombre_continente
        entry.valueB = r.valor_continental
      }
      byYear.set(r.anio, entry)
    }

    const data: ComparisonPayload = {
      type,
      title: `${labelA} vs ${labelB} · ${indicatorName}`,
      unit,
      entityA: { id: a.toUpperCase(), label: labelA },
      entityB: { id: b.toUpperCase(), label: labelB },
      points: Array.from(byYear.entries()).map(([yr, vals]) => ({
        label: String(yr),
        valueA: vals.valueA,
        valueB: vals.valueB,
        unit,
      })),
    }
    return c.json(tracker.envelope(data))
  }

  if (type === 'ANIO_VS_ANIO') {
    const entity = (c.req.query('entity') || 'COL').trim().toUpperCase()
    const yearA = Number(a)
    const yearB = Number(b)

    if (entity === 'GLOBAL') {
      const rows = await tracker.track<{
        codigo_indicador: string
        nombre_indicador: string
        unidad_medida: string
        anio: number
        valor: number
      }>({
        endpoint: 'GET /api/compare',
        operation: 'SELECT',
        badges: ['INNER_JOIN', 'WHERE_FILTER'],
        tables: ['medicion_global', 'indicador_climatico'],
        academicNote: 'Compara todos los indicadores globales entre dos años seleccionados.',
        sql: `
SELECT ic.codigo_indicador, ic.nombre_indicador, ic.unidad_medida, mg.anio, mg.valor
FROM medicion_global mg
INNER JOIN indicador_climatico ic ON mg.id_indicador = ic.id_indicador
WHERE mg.anio IN ($1, $2)
ORDER BY ic.id_indicador ASC, mg.anio ASC
`,
        params: [yearA, yearB],
      })

      const byInd = new Map<string, { label: string; unit: string; valueA: number | null; valueB: number | null }>()
      for (const r of rows) {
        const current = byInd.get(r.codigo_indicador) ?? {
          label: `${r.nombre_indicador} (${r.unidad_medida})`,
          unit: r.unidad_medida,
          valueA: null,
          valueB: null,
        }
        if (r.anio === yearA) current.valueA = r.valor
        if (r.anio === yearB) current.valueB = r.valor
        byInd.set(r.codigo_indicador, current)
      }

      const data: ComparisonPayload = {
        type,
        title: `Planeta Tierra: ${yearA} vs ${yearB}`,
        unit: 'Múltiples unidades',
        entityA: { id: String(yearA), label: `Año ${yearA}` },
        entityB: { id: String(yearB), label: `Año ${yearB}` },
        points: Array.from(byInd.values()).map((item) => ({
          label: item.label,
          valueA: item.valueA,
          valueB: item.valueB,
          unit: item.unit,
        })),
      }
      return c.json(tracker.envelope(data))
    }

    const rows = await tracker.track<{
      nombre_pais: string
      codigo_indicador: string
      nombre_indicador: string
      unidad_medida: string
      anio: number
      valor: number
    }>({
      endpoint: 'GET /api/compare',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'WHERE_FILTER'],
      tables: ['medicion_pais', 'pais', 'indicador_climatico'],
      academicNote: 'Compara los indicadores nacionales de un país entre dos años distintos.',
      sql: `
SELECT p.nombre_pais, ic.codigo_indicador, ic.nombre_indicador, ic.unidad_medida, mp.anio, mp.valor
FROM medicion_pais mp
INNER JOIN pais p ON mp.codigo_pais = p.codigo_pais
INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
WHERE mp.codigo_pais = $1 AND mp.anio IN ($2, $3)
ORDER BY ic.id_indicador ASC, mp.anio ASC
`,
      params: [entity, yearA, yearB],
    })

    const byInd = new Map<string, { label: string; unit: string; valueA: number | null; valueB: number | null }>()
    let countryLabel = entity
    for (const r of rows) {
      countryLabel = r.nombre_pais
      const current = byInd.get(r.codigo_indicador) ?? {
        label: `${r.nombre_indicador} (${r.unidad_medida})`,
        unit: r.unidad_medida,
        valueA: null,
        valueB: null,
      }
      if (r.anio === yearA) current.valueA = r.valor
      if (r.anio === yearB) current.valueB = r.valor
      byInd.set(r.codigo_indicador, current)
    }

    const data: ComparisonPayload = {
      type,
      title: `${countryLabel}: ${yearA} vs ${yearB}`,
      unit: 'Múltiples unidades',
      entityA: { id: String(yearA), label: `Año ${yearA}` },
      entityB: { id: String(yearB), label: `Año ${yearB}` },
      points: Array.from(byInd.values()).map((item) => ({
        label: item.label,
        valueA: item.valueA,
        valueB: item.valueB,
        unit: item.unit,
      })),
    }
    return c.json(tracker.envelope(data))
  }

  // Por defecto: PAIS_VS_PAIS
  const rows = await tracker.track<{
    anio: number
    codigo_pais: string
    nombre_pais: string
    nombre_indicador: string
    unidad_medida: string
    valor: number
  }>({
    endpoint: 'GET /api/compare',
    operation: 'SELECT',
    badges: ['INNER_JOIN', 'WHERE_FILTER'],
    tables: ['medicion_pais', 'pais', 'indicador_climatico'],
    academicNote:
      'Cruza las series históricas reales de dos países mediante INNER JOIN entre medicion_pais, pais e indicador_climatico.',
    sql: `
SELECT mp.anio, p.codigo_pais, p.nombre_pais, ic.nombre_indicador, ic.unidad_medida, mp.valor
FROM medicion_pais mp
INNER JOIN pais p ON mp.codigo_pais = p.codigo_pais
INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
WHERE mp.codigo_pais IN (UPPER($1), UPPER($2))
  AND ic.codigo_indicador = UPPER($3)
  AND mp.anio BETWEEN $4 AND $5
ORDER BY mp.anio ASC
`,
    params: [a, b, indicatorCode, fromYear, toYear],
  })

  const byYear = new Map<number, { valueA: number | null; valueB: number | null }>()
  let labelA = a.toUpperCase()
  let labelB = b.toUpperCase()
  let unit = ''
  let indicatorName = indicatorCode

  for (const r of rows) {
    unit = r.unidad_medida
    indicatorName = r.nombre_indicador
    const entry = byYear.get(r.anio) ?? { valueA: null, valueB: null }
    if (r.codigo_pais === a.toUpperCase()) {
      labelA = r.nombre_pais
      entry.valueA = r.valor
    }
    if (r.codigo_pais === b.toUpperCase()) {
      labelB = r.nombre_pais
      entry.valueB = r.valor
    }
    byYear.set(r.anio, entry)
  }

  const data: ComparisonPayload = {
    type: 'PAIS_VS_PAIS',
    title: `${labelA} vs ${labelB} · ${indicatorName}`,
    unit,
    entityA: { id: a.toUpperCase(), label: labelA },
    entityB: { id: b.toUpperCase(), label: labelB },
    points: Array.from(byYear.entries()).map(([yr, vals]) => ({
      label: String(yr),
      valueA: vals.valueA,
      valueB: vals.valueB,
      unit,
    })),
  }
  return c.json(tracker.envelope(data))
})

// 8. Sistema solar y Easter Eggs
app.get('/solar-system', async (c) => {
  const tracker = new QueryTracker()
  const bodies = await tracker.track<CelestialBodyItem>({
    endpoint: 'GET /api/solar-system',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['cuerpo_celeste'],
    academicNote: 'Consulta los 9 astros del Sistema Solar ordenados por distancia orbital.',
    sql: `
SELECT id_cuerpo, nombre_es, orden_solar, tipo_cuerpo, temp_media_c, temp_min_c, temp_max_c,
       gravedad_ms2, distancia_sol_ua, periodo_orbital_dias, numero_lunas, tiene_anillos,
       composicion_atmosferica, fenomeno_climatico_clave, comparacion_con_tierra
FROM cuerpo_celeste
ORDER BY orden_solar ASC
`,
  })
  return c.json(tracker.envelope(bodies))
})

app.get('/solar-system/:id', async (c) => {
  const tracker = new QueryTracker()
  const id = decodeURIComponent(c.req.param('id')).trim()

  const bodies = await tracker.track<CelestialBodyItem>({
    endpoint: 'GET /api/solar-system/:id',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['cuerpo_celeste'],
    academicNote: 'Consulta la ficha planetaria y climática del astro seleccionado en el globo 3D.',
    sql: `
SELECT id_cuerpo, nombre_es, orden_solar, tipo_cuerpo, temp_media_c, temp_min_c, temp_max_c,
       gravedad_ms2, distancia_sol_ua, periodo_orbital_dias, numero_lunas, tiene_anillos,
       composicion_atmosferica, fenomeno_climatico_clave, comparacion_con_tierra
FROM cuerpo_celeste
WHERE LOWER(id_cuerpo) = LOWER($1)
LIMIT 1
`,
    params: [id],
  })

  if (bodies.length === 0) {
    return c.json({ ok: false, error: `Cuerpo celeste no encontrado: ${id}` }, 404)
  }

  const eggs = await tracker.track<EasterEggItem>({
    endpoint: 'GET /api/solar-system/:id',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['easter_egg'],
    academicNote: 'Verifica si existen Easter Eggs espaciales asociados a este astro.',
    sql: `
SELECT id_egg, codigo_secreto, titulo, ambito, id_cuerpo, codigo_pais,
       latitud, longitud, anio_referencia, pista_busqueda, descripcion_secreta, dato_cientifico_real
FROM easter_egg
WHERE id_cuerpo = $1
ORDER BY id_egg ASC
`,
    params: [bodies[0].id_cuerpo],
  })

  return c.json(tracker.envelope({ body: bodies[0], easterEggs: eggs }))
})

app.get('/easter-eggs', async (c) => {
  const tracker = new QueryTracker()
  const rows = await tracker.track<EasterEggItem>({
    endpoint: 'GET /api/easter-eggs',
    operation: 'SELECT',
    badges: ['LEFT_JOIN'],
    tables: ['easter_egg', 'pais', 'cuerpo_celeste'],
    academicNote:
      'Lista todos los Easter Eggs terrestres y espaciales mediante LEFT JOIN a pais y cuerpo_celeste.',
    sql: `
SELECT
  ee.id_egg, ee.codigo_secreto, ee.titulo, ee.ambito, ee.id_cuerpo,
  cc.nombre_es AS nombre_cuerpo, ee.codigo_pais, p.nombre_pais,
  ee.latitud, ee.longitud, ee.anio_referencia, ee.pista_busqueda,
  ee.descripcion_secreta, ee.dato_cientifico_real
FROM easter_egg ee
LEFT JOIN pais p ON ee.codigo_pais = p.codigo_pais
LEFT JOIN cuerpo_celeste cc ON ee.id_cuerpo = cc.id_cuerpo
ORDER BY ee.ambito ASC, ee.id_egg ASC
`,
  })
  return c.json(tracker.envelope(rows))
})

// 9. Estaciones y sincronizacion en vivo con Open-Meteo (Lista blanca + Cooldown + UPSERT)
app.get('/stations', async (c) => {
  const tracker = new QueryTracker()
  const rows = await tracker.track<{
    id_estacion: string
    nombre_estacion: string
    codigo_pais: string
    nombre_pais: string
    tipo_fuente: string
    estado_operativo: string
    es_sincronizable_live: boolean
    latitud: number
    longitud: number
  }>({
    endpoint: 'GET /api/stations',
    operation: 'SELECT',
    badges: ['INNER_JOIN'],
    tables: ['estacion', 'pais'],
    academicNote: 'Lista las 18 estaciones y puntos de monitoreo habilitados junto a su país.',
    sql: `
SELECT e.id_estacion, e.nombre_estacion, e.codigo_pais, p.nombre_pais,
       e.tipo_fuente, e.estado_operativo, e.es_sincronizable_live, e.latitud, e.longitud
FROM estacion e
INNER JOIN pais p ON e.codigo_pais = p.codigo_pais
ORDER BY e.id_estacion ASC
`,
  })
  return c.json(tracker.envelope(rows))
})

app.post('/stations/:id/sync', async (c) => {
  const tracker = new QueryTracker()
  const stationId = decodeURIComponent(c.req.param('id')).trim().toUpperCase()

  const stations = await tracker.track<{
    id_estacion: string
    nombre_estacion: string
    latitud: number
    longitud: number
    tipo_fuente: string
    estado_operativo: string
    es_sincronizable_live: boolean
  }>({
    endpoint: 'POST /api/stations/:id/sync',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['estacion'],
    academicNote: 'Valida que la estación pertenezca a la lista blanca sincronizable antes de consultar Open-Meteo.',
    sql: `
SELECT id_estacion, nombre_estacion, latitud, longitud, tipo_fuente, estado_operativo, es_sincronizable_live
FROM estacion
WHERE UPPER(id_estacion) = $1
LIMIT 1
`,
    params: [stationId],
  })

  if (stations.length === 0) {
    return c.json({ ok: false, error: `Estación no encontrada en lista blanca: ${stationId}` }, 404)
  }

  const station = stations[0]
  if (!station.es_sincronizable_live || station.estado_operativo === 'INACTIVA') {
    return c.json(
      { ok: false, error: `La estación ${station.id_estacion} está inactiva o fuera de lista blanca.` },
      403,
    )
  }

  const now = Date.now()
  const lastSync = lastSyncByStation.get(station.id_estacion) ?? 0
  const elapsed = now - lastSync
  if (elapsed < SYNC_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((SYNC_COOLDOWN_MS - elapsed) / 1000)
    return c.json(
      {
        ok: false,
        error: `Cooldown activo para ${station.nombre_estacion}. Espera ${retryAfterSeconds}s antes de volver a sincronizar.`,
        retryAfterSeconds,
      },
      429,
    )
  }

  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${station.latitud}` +
    `&longitude=${station.longitud}` +
    `&current=pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide`

  const res = await fetch(url, { headers: { 'User-Agent': 'AtmoScope-API/1.0' } })
  if (!res.ok) {
    return c.json({ ok: false, error: `Open-Meteo respondió con estado ${res.status}` }, 502)
  }

  const payload = (await res.json()) as {
    current?: Record<string, string | number | null | undefined>
  }
  const current = payload?.current
  const rawTime = typeof current?.time === 'string' ? current.time : null
  if (!current || !rawTime) {
    return c.json({ ok: false, error: 'Open-Meteo no devolvió lecturas actuales válidas.' }, 502)
  }

  const timestamp = new Date(rawTime.endsWith('Z') ? rawTime : `${rawTime}:00Z`)
  if (Number.isNaN(timestamp.getTime())) {
    return c.json({ ok: false, error: 'Marca de tiempo inválida recibida desde Open-Meteo.' }, 502)
  }

  const stationIds: string[] = []
  const pollutantIds: number[] = []
  const timestamps: string[] = []
  const values: number[] = []

  for (const [metricKey, pollutantId] of Object.entries(POLLUTANT_IDS_BY_METRIC)) {
    const numVal = Number(current[metricKey])
    if (current[metricKey] !== null && current[metricKey] !== undefined && Number.isFinite(numVal) && numVal >= 0) {
      stationIds.push(station.id_estacion)
      pollutantIds.push(pollutantId)
      timestamps.push(timestamp.toISOString())
      values.push(Number(numVal.toFixed(2)))
    }
  }

  if (stationIds.length === 0) {
    return c.json({ ok: false, error: 'No hubo valores numéricos válidos en Open-Meteo.' }, 502)
  }

  const upsertedRows = await tracker.track<{
    id_registro: number
    id_estacion: string
    id_contaminante: number
    fecha_hora: string
    valor_medido: number
    origen_registro: string
  }>({
    endpoint: 'POST /api/stations/:id/sync',
    operation: 'INSERT',
    badges: ['UPSERT_ON_CONFLICT'],
    tables: ['registro_calidad'],
    academicNote:
      'Ejecuta DML real INSERT ... ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO UPDATE guardando datos satelitales CAMS de Open-Meteo sin duplicar lecturas horarias.',
    sql: `
INSERT INTO registro_calidad (id_estacion, id_contaminante, fecha_hora, valor_medido, origen_registro)
SELECT u_est, u_cont, u_fecha, u_val, 'OPEN_METEO_LIVE'
FROM UNNEST($1::varchar[], $2::smallint[], $3::timestamptz[], $4::numeric[])
  AS t(u_est, u_cont, u_fecha, u_val)
ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO UPDATE SET
  valor_medido = EXCLUDED.valor_medido,
  origen_registro = EXCLUDED.origen_registro
RETURNING id_registro, id_estacion, id_contaminante, fecha_hora::text, valor_medido, origen_registro
`,
    params: [stationIds, pollutantIds, timestamps, values],
  })

  lastSyncByStation.set(station.id_estacion, now)

  return c.json(
    tracker.envelope({
      station,
      syncedAt: timestamp.toISOString(),
      upsertedCount: upsertedRows.length,
      readings: upsertedRows,
    }),
  )
})

// 10. Flujos DML seguros de Usuarios Demo y Reset
app.get('/users/:userId/dashboard', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  if (!Number.isInteger(userId) || userId <= 0) {
    return c.json({ ok: false, error: 'ID de usuario inválido.' }, 400)
  }

  const users = await tracker.track<DemoUserItem>({
    endpoint: 'GET /api/users/:userId/dashboard',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['usuario'],
    academicNote: 'Selecciona el perfil demo activo validando es_usuario_demo = TRUE.',
    sql: `SELECT id_usuario, username, email, rol, fecha_creacion::text FROM usuario WHERE id_usuario = $1 AND es_usuario_demo = TRUE LIMIT 1`,
    params: [userId],
  })

  if (users.length === 0) {
    return c.json({ ok: false, error: `Usuario demo no encontrado: ${userId}` }, 404)
  }

  const [subscriptions, comparisons] = await Promise.all([
    tracker.track<UserDashboardPayload['subscriptions'][number]>({
      endpoint: 'GET /api/users/:userId/dashboard',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'WHERE_FILTER'],
      tables: ['usuario_estacion', 'estacion'],
      academicNote: 'Consulta las estaciones suscritas por el usuario resolviendo la tabla puente N:M usuario_estacion.',
      sql: `
SELECT ue.id_usuario, ue.id_estacion, e.nombre_estacion, e.codigo_pais, e.tipo_fuente,
       ue.notificaciones_activas, ue.fecha_agregado::text, ue.es_semilla_base
FROM usuario_estacion ue
INNER JOIN estacion e ON ue.id_estacion = e.id_estacion
WHERE ue.id_usuario = $1
ORDER BY ue.fecha_agregado DESC
`,
      params: [userId],
    }),
    tracker.track<UserDashboardPayload['comparisons'][number]>({
      endpoint: 'GET /api/users/:userId/dashboard',
      operation: 'SELECT',
      badges: ['LEFT_JOIN', 'WHERE_FILTER'],
      tables: ['comparacion_guardada', 'indicador_climatico'],
      academicNote: 'Recupera las comparaciones climáticas guardadas por el usuario demo.',
      sql: `
SELECT cg.id_comparacion, cg.id_usuario, cg.titulo_comparacion, cg.tipo_comparacion,
       cg.entidad_a, cg.entidad_b, cg.id_indicador, ic.codigo_indicador,
       cg.anio_inicio, cg.anio_fin, cg.es_semilla_base, cg.creado_en::text
FROM comparacion_guardada cg
LEFT JOIN indicador_climatico ic ON cg.id_indicador = ic.id_indicador
WHERE cg.id_usuario = $1
ORDER BY cg.creado_en DESC
`,
      params: [userId],
    }),
  ])

  const data: UserDashboardPayload = {
    user: users[0],
    subscriptions,
    comparisons,
  }
  return c.json(tracker.envelope(data))
})

app.post('/users/:userId/subscriptions', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  const body = (await c.req.json().catch(() => ({}))) as {
    id_estacion?: string
    notificaciones_activas?: boolean
  }
  const stationId = (body.id_estacion || '').trim().toUpperCase()
  const notif = body.notificaciones_activas ?? true

  if (!Number.isInteger(userId) || userId <= 0 || !stationId) {
    return c.json({ ok: false, error: 'Se requiere userId válido e id_estacion.' }, 400)
  }

  const validCheck = await tracker.track<{ total_subs: number; user_ok: boolean; station_ok: boolean }>({
    endpoint: 'POST /api/users/:userId/subscriptions',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['usuario', 'estacion', 'usuario_estacion'],
    academicNote: 'Verifica usuario demo, estación existente y tope máximo de 12 suscripciones.',
    sql: `
SELECT
  EXISTS(SELECT 1 FROM usuario WHERE id_usuario = $1 AND es_usuario_demo = TRUE) AS user_ok,
  EXISTS(SELECT 1 FROM estacion WHERE id_estacion = $2) AS station_ok,
  (SELECT COUNT(*) FROM usuario_estacion WHERE id_usuario = $1) AS total_subs
`,
    params: [userId, stationId],
  })

  if (!validCheck[0]?.user_ok || !validCheck[0]?.station_ok) {
    return c.json({ ok: false, error: 'Usuario demo o estación inexistente.' }, 404)
  }
  if (validCheck[0].total_subs >= 12) {
    return c.json({ ok: false, error: 'Límite máximo de 12 suscripciones demo alcanzado.' }, 429)
  }

  const inserted = await tracker.track<{
    id_usuario: number
    id_estacion: string
    notificaciones_activas: boolean
    fecha_agregado: string
  }>({
    endpoint: 'POST /api/users/:userId/subscriptions',
    operation: 'INSERT',
    badges: ['UPSERT_ON_CONFLICT'],
    tables: ['usuario_estacion'],
    academicNote:
      'Ejecuta INSERT en la tabla puente N:M usuario_estacion con ON CONFLICT DO UPDATE sobre la clave primaria compuesta (id_usuario, id_estacion).',
    sql: `
INSERT INTO usuario_estacion (id_usuario, id_estacion, notificaciones_activas, es_semilla_base)
VALUES ($1, $2, $3, FALSE)
ON CONFLICT (id_usuario, id_estacion) DO UPDATE SET
  notificaciones_activas = EXCLUDED.notificaciones_activas
RETURNING id_usuario, id_estacion, notificaciones_activas, fecha_agregado::text
`,
    params: [userId, stationId, notif],
  })

  return c.json(tracker.envelope(inserted[0]), 201)
})

app.patch('/users/:userId/subscriptions/:stationId', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  const stationId = decodeURIComponent(c.req.param('stationId')).trim().toUpperCase()
  const body = (await c.req.json().catch(() => ({}))) as { notificaciones_activas?: boolean }

  if (!Number.isInteger(userId) || typeof body.notificaciones_activas !== 'boolean') {
    return c.json({ ok: false, error: 'Se requiere notificaciones_activas booleano.' }, 400)
  }

  const updated = await tracker.track<{
    id_usuario: number
    id_estacion: string
    notificaciones_activas: boolean
  }>({
    endpoint: 'PATCH /api/users/:userId/subscriptions/:stationId',
    operation: 'UPDATE',
    badges: ['WHERE_FILTER'],
    tables: ['usuario_estacion'],
    academicNote: 'Ejecuta UPDATE directo sobre la clave compuesta de usuario_estacion.',
    sql: `
UPDATE usuario_estacion
SET notificaciones_activas = $3
WHERE id_usuario = $1 AND id_estacion = $2
RETURNING id_usuario, id_estacion, notificaciones_activas
`,
    params: [userId, stationId, body.notificaciones_activas],
  })

  if (updated.length === 0) {
    return c.json({ ok: false, error: 'Suscripción no encontrada.' }, 404)
  }
  return c.json(tracker.envelope(updated[0]))
})

app.delete('/users/:userId/subscriptions/:stationId', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  const stationId = decodeURIComponent(c.req.param('stationId')).trim().toUpperCase()

  const deleted = await tracker.track<{ id_usuario: number; id_estacion: string }>({
    endpoint: 'DELETE /api/users/:userId/subscriptions/:stationId',
    operation: 'DELETE',
    badges: ['WHERE_FILTER'],
    tables: ['usuario_estacion'],
    academicNote: 'Ejecuta DELETE controlado sobre la relación usuario_estacion.',
    sql: `
DELETE FROM usuario_estacion
WHERE id_usuario = $1 AND id_estacion = $2
RETURNING id_usuario, id_estacion
`,
    params: [userId, stationId],
  })

  if (deleted.length === 0) {
    return c.json({ ok: false, error: 'Suscripción no encontrada para eliminar.' }, 404)
  }
  return c.json(tracker.envelope(deleted[0]))
})

app.post('/users/:userId/comparisons', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  const body = (await c.req.json().catch(() => ({}))) as {
    titulo_comparacion?: string
    tipo_comparacion?: ComparisonPayload['type']
    entidad_a?: string
    entidad_b?: string
    id_indicador?: number | null
    anio_inicio?: number | null
    anio_fin?: number | null
  }

  if (!Number.isInteger(userId) || !body.titulo_comparacion || !body.tipo_comparacion || !body.entidad_a || !body.entidad_b) {
    return c.json({ ok: false, error: 'Faltan campos obligatorios para guardar comparación.' }, 400)
  }

  const countRows = await tracker.track<{ total: number; user_ok: boolean }>({
    endpoint: 'POST /api/users/:userId/comparisons',
    operation: 'SELECT',
    badges: ['WHERE_FILTER'],
    tables: ['usuario', 'comparacion_guardada'],
    academicNote: 'Valida usuario demo y cuota máxima de 15 comparaciones guardadas.',
    sql: `
SELECT
  EXISTS(SELECT 1 FROM usuario WHERE id_usuario = $1 AND es_usuario_demo = TRUE) AS user_ok,
  (SELECT COUNT(*) FROM comparacion_guardada WHERE id_usuario = $1) AS total
`,
    params: [userId],
  })

  if (!countRows[0]?.user_ok) {
    return c.json({ ok: false, error: 'Usuario demo no válido.' }, 404)
  }
  if (countRows[0].total >= 15) {
    return c.json({ ok: false, error: 'Límite máximo de 15 comparaciones guardadas alcanzado.' }, 429)
  }

  const inserted = await tracker.track<{ id_comparacion: number; titulo_comparacion: string }>({
    endpoint: 'POST /api/users/:userId/comparisons',
    operation: 'INSERT',
    badges: ['WHERE_FILTER'],
    tables: ['comparacion_guardada'],
    academicNote: 'Inserta una nueva comparación persistente asociada al usuario demo.',
    sql: `
INSERT INTO comparacion_guardada (
  id_usuario, titulo_comparacion, tipo_comparacion, entidad_a, entidad_b,
  id_indicador, anio_inicio, anio_fin, es_semilla_base
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE)
RETURNING id_comparacion, titulo_comparacion, tipo_comparacion, entidad_a, entidad_b, creado_en::text
`,
    params: [
      userId,
      body.titulo_comparacion.slice(0, 140),
      body.tipo_comparacion,
      body.entidad_a.slice(0, 30),
      body.entidad_b.slice(0, 30),
      body.id_indicador ?? null,
      body.anio_inicio ?? null,
      body.anio_fin ?? null,
    ],
  })

  return c.json(tracker.envelope(inserted[0]), 201)
})

app.delete('/users/:userId/comparisons/:compId', async (c) => {
  const tracker = new QueryTracker()
  const userId = Number(c.req.param('userId'))
  const compId = Number(c.req.param('compId'))

  const deleted = await tracker.track<{ id_comparacion: number }>({
    endpoint: 'DELETE /api/users/:userId/comparisons/:compId',
    operation: 'DELETE',
    badges: ['WHERE_FILTER'],
    tables: ['comparacion_guardada'],
    academicNote: 'Elimina una comparación guardada verificando pertenencia al usuario demo.',
    sql: `
DELETE FROM comparacion_guardada
WHERE id_comparacion = $1 AND id_usuario = $2
RETURNING id_comparacion
`,
    params: [compId, userId],
  })

  if (deleted.length === 0) {
    return c.json({ ok: false, error: 'Comparación no encontrada.' }, 404)
  }
  return c.json(tracker.envelope(deleted[0]))
})

app.post('/demo/reset', async (c) => {
  const tracker = new QueryTracker()
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    const delSubs = await tracker.track({
      endpoint: 'POST /api/demo/reset',
      operation: 'DELETE',
      badges: ['TRANSACTION', 'WHERE_FILTER'],
      tables: ['usuario_estacion'],
      academicNote: 'Limpia suscripciones temporales creadas durante demostraciones.',
      client,
      sql: `DELETE FROM usuario_estacion WHERE es_semilla_base = FALSE`,
    })

    const delComps = await tracker.track({
      endpoint: 'POST /api/demo/reset',
      operation: 'DELETE',
      badges: ['TRANSACTION', 'WHERE_FILTER'],
      tables: ['comparacion_guardada'],
      academicNote: 'Elimina comparaciones temporales no marcadas como semilla base.',
      client,
      sql: `DELETE FROM comparacion_guardada WHERE es_semilla_base = FALSE`,
    })

    const delManualReadings = await tracker.track({
      endpoint: 'POST /api/demo/reset',
      operation: 'DELETE',
      badges: ['TRANSACTION', 'WHERE_FILTER'],
      tables: ['registro_calidad'],
      academicNote: 'Depura registros marcados como MANUAL_DEMO manteniendo datos reales.',
      client,
      sql: `DELETE FROM registro_calidad WHERE origen_registro = 'MANUAL_DEMO'`,
    })

    const restoredSubs = await tracker.track({
      endpoint: 'POST /api/demo/reset',
      operation: 'INSERT',
      badges: ['TRANSACTION', 'UPSERT_ON_CONFLICT'],
      tables: ['usuario_estacion'],
      academicNote:
        'Restaura atómicamente dentro de una transacción las 6 suscripciones originales del Momento 2 mediante ON CONFLICT DO UPDATE.',
      client,
      sql: `
INSERT INTO usuario_estacion (id_usuario, id_estacion, fecha_agregado, notificaciones_activas, es_semilla_base)
VALUES
  (1, 'COLBOG001', '2026-09-01 14:30:00+00', TRUE, TRUE),
  (1, 'CHNBEI001', '2026-09-02 09:15:00+00', TRUE, TRUE),
  (2, 'JPTYO001',  '2026-09-05 11:00:00+00', TRUE, TRUE),
  (3, 'COLMED001', '2026-09-11 08:20:00+00', TRUE, TRUE),
  (3, 'MEXCDMX01', '2026-09-11 08:25:00+00', FALSE, TRUE),
  (4, 'DEUBER001', '2026-09-14 16:45:00+00', TRUE, TRUE)
ON CONFLICT (id_usuario, id_estacion) DO UPDATE SET
  notificaciones_activas = EXCLUDED.notificaciones_activas,
  es_semilla_base = TRUE
RETURNING id_usuario, id_estacion
`,
    })

    await client.query('COMMIT')
    lastSyncByStation.clear()

    return c.json(
      tracker.envelope({
        resetCompleted: true,
        removedSubscriptions: delSubs.length,
        removedComparisons: delComps.length,
        removedManualReadings: delManualReadings.length,
        restoredBaseSubscriptions: restoredSubs.length,
      }),
    )
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
})

// 11. Consultas academicas insignia guiadas (Cero SQL libre peligroso)
app.get('/academic/queries/:slug', async (c) => {
  const tracker = new QueryTracker()
  const slug = decodeURIComponent(c.req.param('slug')).trim().toLowerCase()

  if (slug === 'excedencias-oms') {
    const rows = await tracker.track<Record<string, unknown>>({
      endpoint: 'GET /api/academic/queries/excedencias-oms',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'WHERE_FILTER'],
      tables: ['registro_calidad', 'estacion', 'pais', 'continente', 'contaminante'],
      academicNote:
        'Consulta 3 del Momento 2 evolucionada: INNER JOIN de 5 tablas para detectar mediciones por encima del límite peligroso OMS.',
      sql: `
SELECT
  r.id_registro,
  ct.nombre_continente AS continente,
  p.nombre_pais AS pais,
  e.nombre_estacion AS estacion,
  e.tipo_fuente,
  c.nombre_contaminante AS contaminante,
  r.valor_medido,
  c.limite_peligroso_oms,
  ROUND((r.valor_medido - c.limite_peligroso_oms)::numeric, 2) AS exceso_sobre_norma,
  r.origen_registro
FROM registro_calidad r
INNER JOIN estacion e ON r.id_estacion = e.id_estacion
INNER JOIN pais p ON e.codigo_pais = p.codigo_pais
INNER JOIN continente ct ON p.id_continente = ct.id_continente
INNER JOIN contaminante c ON r.id_contaminante = c.id_contaminante
WHERE r.valor_medido > c.limite_peligroso_oms
ORDER BY exceso_sobre_norma DESC
LIMIT 25
`,
    })

    const data: AcademicQueryPayload = {
      slug,
      title: 'Reporte de Excedencias OMS (INNER JOIN 5 Tablas)',
      description: 'Cruza lecturas reales con estación, país, continente y umbral normativo OMS.',
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
    }
    return c.json(tracker.envelope(data))
  }

  if (slug === 'auditoria-usuarios-left-join') {
    const rows = await tracker.track<Record<string, unknown>>({
      endpoint: 'GET /api/academic/queries/auditoria-usuarios-left-join',
      operation: 'SELECT',
      badges: ['LEFT_JOIN'],
      tables: ['usuario', 'usuario_estacion', 'estacion'],
      academicNote:
        'Consulta 4 del Momento 2: LEFT JOIN que conserva a TODOS los usuarios, revelando con NULL a quienes aún no monitorean estaciones.',
      sql: `
SELECT
  u.id_usuario,
  u.username,
  u.rol,
  ue.id_estacion,
  e.nombre_estacion,
  ue.notificaciones_activas,
  ue.fecha_agregado::text
FROM usuario u
LEFT JOIN usuario_estacion ue ON u.id_usuario = ue.id_usuario
LEFT JOIN estacion e ON ue.id_estacion = e.id_estacion
ORDER BY u.id_usuario ASC, ue.id_estacion ASC
`,
    })

    const data: AcademicQueryPayload = {
      slug,
      title: 'Auditoría de Usuarios y Estaciones (LEFT JOIN)',
      description: 'Identifica cuentas activas y cuentas sin suscripciones (NULL).',
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
    }
    return c.json(tracker.envelope(data))
  }

  if (slug === 'emergencia-promedio-having') {
    const minAvg = Number(c.req.query('minAvg') ?? 35)
    const safeMinAvg = Number.isFinite(minAvg) ? minAvg : 35
    const rows = await tracker.track<Record<string, unknown>>({
      endpoint: 'GET /api/academic/queries/emergencia-promedio-having',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'GROUP_BY', 'HAVING'],
      tables: ['registro_calidad', 'estacion', 'contaminante'],
      academicNote:
        'Consulta 5 del Momento 2: Agregación por estación y contaminante con COUNT, AVG, MIN, MAX y filtro posterior HAVING.',
      sql: `
SELECT
  e.id_estacion,
  e.nombre_estacion,
  c.nombre_contaminante AS contaminante,
  COUNT(r.id_registro)::int AS total_mediciones,
  ROUND(AVG(r.valor_medido)::numeric, 2) AS promedio_medido,
  MIN(r.valor_medido) AS lectura_minima,
  MAX(r.valor_medido) AS lectura_maxima
FROM registro_calidad r
INNER JOIN estacion e ON r.id_estacion = e.id_estacion
INNER JOIN contaminante c ON r.id_contaminante = c.id_contaminante
GROUP BY e.id_estacion, e.nombre_estacion, c.nombre_contaminante
HAVING AVG(r.valor_medido) > $1
ORDER BY promedio_medido DESC
`,
      params: [safeMinAvg],
    })

    const data: AcademicQueryPayload = {
      slug,
      title: `Zonas con Promedio Crítico > ${safeMinAvg} ug/m3 (GROUP BY + HAVING)`,
      description: 'Agrupa lecturas históricas y en vivo filtrando grupos por promedio.',
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
    }
    return c.json(tracker.envelope(data))
  }

  if (slug === 'continentes-ponderados') {
    const year = Number(c.req.query('year') ?? 2022)
    const safeYear = Number.isInteger(year) ? year : 2022
    const rows = await tracker.track<Record<string, unknown>>({
      endpoint: 'GET /api/academic/queries/continentes-ponderados',
      operation: 'SELECT',
      badges: ['DDL_VIEW', 'GROUP_BY', 'AGGREGATION_WEIGHTED'],
      tables: ['vw_medicion_continente'],
      academicNote:
        'Demuestra cómo una Vista SQL en 3FN evita redundancia calculando sumas y promedios ponderados por población y área.',
      sql: `
SELECT
  nombre_continente AS continente,
  codigo_indicador AS indicador,
  regla_agregacion_continental AS metodo_calculo,
  valor_continental,
  unidad_medida,
  paises_con_datos
FROM vw_medicion_continente
WHERE anio = $1
  AND codigo_indicador IN ('CO2_ANUAL_MT', 'CO2_PER_CAPITA_T', 'BOSQUE_PCT')
ORDER BY codigo_indicador ASC, valor_continental DESC
`,
      params: [safeYear],
    })

    const data: AcademicQueryPayload = {
      slug,
      title: `Agregación Continental Ponderada — Año ${safeYear} (VIEW + GROUP BY)`,
      description: 'Cálculo dinámico por continente sin almacenar datos derivados redundantes.',
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
    }
    return c.json(tracker.envelope(data))
  }

  if (slug === 'ranking-emisiones-ventana') {
    const year = Number(c.req.query('year') ?? 2022)
    const safeYear = Number.isInteger(year) ? year : 2022
    const rows = await tracker.track<Record<string, unknown>>({
      endpoint: 'GET /api/academic/queries/ranking-emisiones-ventana',
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'WINDOW_FUNCTION', 'WHERE_FILTER'],
      tables: ['medicion_pais', 'pais', 'continente', 'indicador_climatico'],
      academicNote:
        'Usa la función ventana RANK() OVER (PARTITION BY continente ORDER BY valor DESC) para obtener el Top 3 emisor dentro de cada continente.',
      sql: `
WITH ranking_continental AS (
  SELECT
    c.nombre_continente AS continente,
    p.codigo_pais,
    p.nombre_pais AS pais,
    mp.valor AS co2_mt,
    RANK() OVER (PARTITION BY c.id_continente ORDER BY mp.valor DESC) AS puesto_continental
  FROM medicion_pais mp
  INNER JOIN pais p ON mp.codigo_pais = p.codigo_pais
  INNER JOIN continente c ON p.id_continente = c.id_continente
  INNER JOIN indicador_climatico ic ON mp.id_indicador = ic.id_indicador
  WHERE ic.codigo_indicador = 'CO2_ANUAL_MT'
    AND mp.anio = $1
)
SELECT continente, puesto_continental::int, codigo_pais, pais, co2_mt
FROM ranking_continental
WHERE puesto_continental <= 3
ORDER BY continente ASC, puesto_continental ASC
`,
      params: [safeYear],
    })

    const data: AcademicQueryPayload = {
      slug,
      title: `Top 3 Emisores CO2 por Continente — ${safeYear} (RANK() OVER PARTITION)`,
      description: 'Función ventana analítica avanzada sobre datos reales de Our World in Data.',
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
    }
    return c.json(tracker.envelope(data))
  }

  return c.json({ ok: false, error: `Consulta académica desconocida: ${slug}` }, 404)
})

// 12. Explorador didactico estilo phpMyAdmin / pgAdmin (Lista blanca estricta)
const SCHEMA_CATALOG: ReadonlyArray<{ name: string; kind: 'TABLE' | 'VIEW'; group: string }> = [
  { name: 'continente', kind: 'TABLE', group: 'Geografía' },
  { name: 'pais', kind: 'TABLE', group: 'Geografía' },
  { name: 'ciudad_zona', kind: 'TABLE', group: 'Geografía' },
  { name: 'estacion', kind: 'TABLE', group: 'Calidad del Aire' },
  { name: 'contaminante', kind: 'TABLE', group: 'Calidad del Aire' },
  { name: 'registro_calidad', kind: 'TABLE', group: 'Calidad del Aire' },
  { name: 'indicador_climatico', kind: 'TABLE', group: 'Series Climáticas 3FN' },
  { name: 'medicion_pais', kind: 'TABLE', group: 'Series Climáticas 3FN' },
  { name: 'medicion_global', kind: 'TABLE', group: 'Series Climáticas 3FN' },
  { name: 'categoria_evento', kind: 'TABLE', group: 'Historia y Espacio' },
  { name: 'evento_historico', kind: 'TABLE', group: 'Historia y Espacio' },
  { name: 'cuerpo_celeste', kind: 'TABLE', group: 'Historia y Espacio' },
  { name: 'easter_egg', kind: 'TABLE', group: 'Historia y Espacio' },
  { name: 'usuario', kind: 'TABLE', group: 'Interacción Demo' },
  { name: 'usuario_estacion', kind: 'TABLE', group: 'Interacción Demo' },
  { name: 'comparacion_guardada', kind: 'TABLE', group: 'Interacción Demo' },
  { name: 'vw_medicion_continente', kind: 'VIEW', group: 'Vistas Analíticas' },
  { name: 'vw_ultimo_indicador_pais', kind: 'VIEW', group: 'Vistas Analíticas' },
  { name: 'vw_excedencias_oms', kind: 'VIEW', group: 'Vistas Analíticas' },
  { name: 'vw_auditoria_usuarios_estaciones', kind: 'VIEW', group: 'Vistas Analíticas' },
]

const ALLOWED_SCHEMA_MAP = new Map(SCHEMA_CATALOG.map((item) => [item.name, item]))

app.get('/schema/tables', async (c) => {
  const tracker = new QueryTracker()
  const unionSql = SCHEMA_CATALOG.map(
    (item) => `SELECT '${item.name}' AS table_name, COUNT(*)::int AS row_count FROM "${item.name}"`,
  ).join('\nUNION ALL\n')

  const counts = await tracker.track<{ table_name: string; row_count: number }>({
    endpoint: 'GET /api/schema/tables',
    operation: 'SELECT',
    badges: ['DDL_VIEW'],
    tables: SCHEMA_CATALOG.map((i) => i.name),
    academicNote:
      'Obtiene en vivo el conteo exacto de filas de las 16 tablas y 4 vistas del esquema público para el árbol estilo phpMyAdmin.',
    sql: unionSql,
  })

  const countMap = new Map(counts.map((r) => [r.table_name, r.row_count]))
  const data: SchemaTableSummary[] = SCHEMA_CATALOG.map((item) => ({
    name: item.name,
    kind: item.kind,
    group: item.group,
    rowCount: countMap.get(item.name) ?? 0,
  }))

  return c.json(tracker.envelope(data))
})

app.get('/schema/browse/:name', async (c) => {
  const tracker = new QueryTracker()
  const name = decodeURIComponent(c.req.param('name')).trim().toLowerCase()
  const meta = ALLOWED_SCHEMA_MAP.get(name)

  if (!meta) {
    return c.json({ ok: false, error: `Tabla o vista no permitida: ${name}` }, 404)
  }

  const rawLimit = Number(c.req.query('limit') ?? 20)
  const rawOffset = Number(c.req.query('offset') ?? 0)
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? rawLimit : 20
  const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0

  const [countRows, columnsRaw, constraintsRaw, rows] = await Promise.all([
    tracker.track<{ total: number }>({
      endpoint: `GET /api/schema/browse/${name}`,
      operation: 'SELECT',
      badges: ['WHERE_FILTER'],
      tables: [name],
      academicNote: `Cuenta el total de registros actuales en ${name} para paginación estilo phpMyAdmin.`,
      sql: `SELECT COUNT(*)::int AS total FROM "${name}"`,
    }),
    tracker.track<{
      column_name: string
      data_type: string
      is_nullable: string
      column_default: string | null
    }>({
      endpoint: `GET /api/schema/browse/${name}`,
      operation: 'SELECT',
      badges: ['DDL_VIEW', 'WHERE_FILTER'],
      tables: ['information_schema.columns'],
      academicNote: `Inspecciona el catálogo del sistema information_schema.columns para mostrar la Estructura DDL real de ${name}.`,
      sql: `
SELECT column_name, udt_name AS data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = $1
ORDER BY ordinal_position ASC
`,
      params: [name],
    }),
    tracker.track<{ column_name: string; constraint_type: string }>({
      endpoint: `GET /api/schema/browse/${name}`,
      operation: 'SELECT',
      badges: ['INNER_JOIN', 'DDL_VIEW'],
      tables: ['information_schema.table_constraints', 'information_schema.key_column_usage'],
      academicNote: `Consulta llaves PK, FK y UNIQUE declaradas sobre ${name}.`,
      sql: `
SELECT kcu.column_name, tc.constraint_type
FROM information_schema.table_constraints tc
INNER JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
WHERE tc.table_schema = 'public' AND tc.table_name = $1
`,
      params: [name],
    }),
    tracker.track<Record<string, unknown>>({
      endpoint: `GET /api/schema/browse/${name}`,
      operation: 'SELECT',
      badges: ['WHERE_FILTER'],
      tables: [name],
      academicNote: `Examina ${limit} filas reales de ${name} desde el desplazamiento ${offset} (pestaña Examinar estilo phpMyAdmin).`,
      sql: `SELECT * FROM "${name}" LIMIT $1 OFFSET $2`,
      params: [limit, offset],
    }),
  ])

  const constraintsByCol = new Map<string, Set<string>>()
  for (const row of constraintsRaw) {
    const set = constraintsByCol.get(row.column_name) ?? new Set<string>()
    set.add(row.constraint_type)
    constraintsByCol.set(row.column_name, set)
  }

  const columns: SchemaColumnInfo[] = columnsRaw.map((col) => ({
    ...col,
    constraints: Array.from(constraintsByCol.get(col.column_name) ?? []),
  }))

  const data: SchemaBrowsePayload = {
    name,
    kind: meta.kind,
    totalRows: countRows[0]?.total ?? rows.length,
    limit,
    offset,
    columns,
    rows,
  }

  return c.json(tracker.envelope(data))
})
