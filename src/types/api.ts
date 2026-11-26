export type SqlOperationType = 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE'

export type SqlClauseBadge =
  | 'DDL_VIEW'
  | 'INNER_JOIN'
  | 'LEFT_JOIN'
  | 'GROUP_BY'
  | 'HAVING'
  | 'WHERE_FILTER'
  | 'DISTINCT_ON'
  | 'UPSERT_ON_CONFLICT'
  | 'AGGREGATION_WEIGHTED'
  | 'WINDOW_FUNCTION'
  | 'TRANSACTION'

export interface SqlTelemetry {
  queryId: string
  endpoint: string
  operation: SqlOperationType
  badges: SqlClauseBadge[]
  sql: string
  sqlInterpolated: string
  params: unknown[]
  tables: string[]
  rowCount: number
  durationMs: number
  executedAt: string
  academicNote: string
  sampleColumns?: string[]
  sampleRows?: Array<Record<string, unknown>>
}

export interface ApiEnvelope<T> {
  ok: true
  data: T
  sqlTelemetry: SqlTelemetry
  extraQueries?: SqlTelemetry[]
}

export interface ApiErrorResponse {
  ok: false
  error: string
  retryAfterSeconds?: number
}

export interface HealthStatus {
  status: 'ok'
  postgresVersion: string
  databaseName: string
  counts: {
    paises: number
    medicionesPais: number
    medicionesGlobal: number
    eventosHistoricos: number
    registrosCalidad: number
    estaciones: number
  }
}

export interface ContinentCatalogItem {
  id_continente: number
  codigo_iso: string
  nombre_continente: string
  nombre_geojson: string
  descripcion_climatica: string
}

export interface IndicatorCatalogItem {
  id_indicador: number
  codigo_indicador: string
  nombre_indicador: string
  unidad_medida: string
  regla_agregacion_continental: string
  fuente_oficial: string
  descripcion: string | null
}

export interface PollutantCatalogItem {
  id_contaminante: number
  codigo_contaminante: string
  nombre_contaminante: string
  unidad_medida: string
  limite_peligroso_oms: number
  descripcion_salud: string | null
}

export interface EventCategoryCatalogItem {
  id_categoria: number
  codigo_categoria: string
  nombre_categoria: string
  color_hex: string
}

export interface DemoUserItem {
  id_usuario: number
  username: string
  email: string
  rol: 'ADMIN' | 'INVESTIGADOR' | 'ANALISTA' | 'CIUDADANO'
  fecha_creacion: string
}

export interface CatalogsPayload {
  continentes: ContinentCatalogItem[]
  indicadores: IndicatorCatalogItem[]
  contaminantes: PollutantCatalogItem[]
  categoriasEvento: EventCategoryCatalogItem[]
  usuariosDemo: DemoUserItem[]
}

export interface GlobalSeriesPoint {
  id_indicador: number
  codigo_indicador: string
  nombre_indicador: string
  unidad_medida: string
  anio: number
  valor: number
}

export interface ContinentalSummaryRow {
  id_continente: number
  codigo_continente: string
  nombre_continente: string
  continente_geojson: string
  id_indicador: number
  codigo_indicador: string
  nombre_indicador: string
  unidad_medida: string
  regla_agregacion_continental: string
  anio: number
  valor_continental: number
  paises_con_datos: number
}

export interface HistoricalEventItem {
  id_evento: number
  slug: string
  ambito: 'GLOBAL' | 'PAIS' | 'ZONA'
  codigo_pais: string | null
  nombre_pais?: string | null
  id_zona: number | null
  nombre_zona?: string | null
  id_categoria: number
  codigo_categoria: string
  nombre_categoria: string
  color_hex: string
  tipo_impacto: 'POSITIVO' | 'NEGATIVO' | 'MIXTO'
  anio_inicio: number
  anio_fin: number | null
  titulo: string
  resumen: string
  estado_antes: string
  estado_despues: string
  severidad_o_magnitud: number
  latitud: number | null
  longitud: number | null
  fuente_referencia: string
}

export interface GlobalOverviewPayload {
  latestYear: number
  globalLatest: GlobalSeriesPoint[]
  globalSeries: GlobalSeriesPoint[]
  continentalSummary: ContinentalSummaryRow[]
  globalEvents: HistoricalEventItem[]
}

export interface ContinentOverviewPayload {
  continente: ContinentCatalogItem
  series: ContinentalSummaryRow[]
  topCountries: Array<{
    codigo_pais: string
    nombre_pais: string
    codigo_indicador: string
    ultimo_anio: number
    ultimo_valor: number
    unidad_medida: string
  }>
  events: HistoricalEventItem[]
}

export interface CountrySummaryItem {
  codigo_pais: string
  codigo_iso2: string | null
  nombre_pais: string
  nombre_geojson: string | null
  id_continente: number
  nombre_continente: string
  continente_geojson: string
  capital: string | null
  poblacion: number | null
  area_km2: number | null
  es_pais_prioritario: boolean
  co2_anual_mt: number | null
  co2_per_capita_t: number | null
  ultimo_anio_co2: number | null
}

export interface CityZoneItem {
  id_zona: number
  codigo_pais: string
  nombre_zona: string
  tipo_zona: 'CAPITAL' | 'HOTSPOT_AMBIENTAL' | 'ESTACION_CIENTIFICA' | 'ZONA_INDUSTRIAL'
  es_capital: boolean
  latitud: number
  longitud: number
  poblacion_aprox: number | null
  clima_predominante: string | null
  descripcion: string | null
}

export interface StationReadingItem {
  id_contaminante: number
  codigo_contaminante: string
  nombre_contaminante: string
  unidad_medida: string
  limite_peligroso_oms: number
  valor_medido: number
  fecha_hora: string
  origen_registro: string
  excede_oms: boolean
}

export interface StationWithReadings {
  id_estacion: string
  nombre_estacion: string
  codigo_pais: string
  id_zona: number | null
  latitud: number
  longitud: number
  tipo_fuente: 'ESTACION_FISICA' | 'MODELO_SATELITAL_CAMS' | 'OBSERVATORIO_ATMOSFERICO'
  estado_operativo: 'ACTIVA' | 'MANTENIMIENTO' | 'INACTIVA'
  es_sincronizable_live: boolean
  lecturas: StationReadingItem[]
}

export interface CountryDetailPayload {
  pais: {
    codigo_pais: string
    codigo_iso2: string | null
    nombre_pais: string
    nombre_geojson: string | null
    id_continente: number
    nombre_continente: string
    continente_geojson: string
    subregion: string | null
    latitud_centro: number | null
    longitud_centro: number | null
    poblacion: number | null
    area_km2: number | null
    es_pais_prioritario: boolean
  }
  zonas: CityZoneItem[]
  indicadoresActuales: Array<{
    id_indicador: number
    codigo_indicador: string
    nombre_indicador: string
    unidad_medida: string
    ultimo_anio: number
    ultimo_valor: number
  }>
  seriesHistoricas: Array<{
    id_indicador: number
    codigo_indicador: string
    nombre_indicador: string
    unidad_medida: string
    anio: number
    valor: number
  }>
  eventos: HistoricalEventItem[]
  estaciones: StationWithReadings[]
}

export interface CelestialBodyItem {
  id_cuerpo: string
  nombre_es: string
  orden_solar: number
  tipo_cuerpo: 'ESTRELLA' | 'PLANETA_ROCOSO' | 'GIGANTE_GASEOSO' | 'GIGANTE_HIELO'
  temp_media_c: number
  temp_min_c: number | null
  temp_max_c: number | null
  gravedad_ms2: number
  distancia_sol_ua: number
  periodo_orbital_dias: number | null
  numero_lunas: number
  tiene_anillos: boolean
  composicion_atmosferica: string
  fenomeno_climatico_clave: string
  comparacion_con_tierra: string
}

export interface EasterEggItem {
  id_egg: number
  codigo_secreto: string
  titulo: string
  ambito: 'TIERRA' | 'ESPACIO'
  id_cuerpo: string | null
  nombre_cuerpo?: string | null
  codigo_pais: string | null
  nombre_pais?: string | null
  latitud: number | null
  longitud: number | null
  anio_referencia: number | null
  pista_busqueda: string
  descripcion_secreta: string
  dato_cientifico_real: string
}

export interface ComparisonPayload {
  type: 'PAIS_VS_PAIS' | 'CONTINENTE_VS_CONTINENTE' | 'ANIO_VS_ANIO' | 'PLANETA_VS_PLANETA'
  title: string
  unit: string
  entityA: { id: string; label: string }
  entityB: { id: string; label: string }
  points: Array<{
    label: string
    valueA: number | null
    valueB: number | null
    unit?: string
  }>
  planetDetails?: {
    a: CelestialBodyItem
    b: CelestialBodyItem
  }
}

export interface UserDashboardPayload {
  user: DemoUserItem
  subscriptions: Array<{
    id_usuario: number
    id_estacion: string
    nombre_estacion: string
    codigo_pais: string
    tipo_fuente: string
    notificaciones_activas: boolean
    fecha_agregado: string
    es_semilla_base: boolean
  }>
  comparisons: Array<{
    id_comparacion: number
    id_usuario: number
    titulo_comparacion: string
    tipo_comparacion: 'PAIS_VS_PAIS' | 'CONTINENTE_VS_CONTINENTE' | 'ANIO_VS_ANIO' | 'PLANETA_VS_PLANETA'
    entidad_a: string
    entidad_b: string
    id_indicador: number | null
    codigo_indicador: string | null
    anio_inicio: number | null
    anio_fin: number | null
    es_semilla_base: boolean
    creado_en: string
  }>
}

export interface AcademicQueryPayload {
  slug: string
  title: string
  description: string
  columns: string[]
  rows: Array<Record<string, unknown>>
}

export interface SchemaTableSummary {
  name: string
  kind: 'TABLE' | 'VIEW'
  group: string
  rowCount: number
}

export interface SchemaColumnInfo {
  column_name: string
  data_type: string
  is_nullable: string
  column_default: string | null
  constraints: string[]
}

export interface SchemaBrowsePayload {
  name: string
  kind: 'TABLE' | 'VIEW'
  totalRows: number
  limit: number
  offset: number
  columns: SchemaColumnInfo[]
  rows: Array<Record<string, unknown>>
}
