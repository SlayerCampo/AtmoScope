import { useAppStore } from '../store/useAppStore'
import type {
  AcademicQueryPayload,
  ApiEnvelope,
  ApiErrorResponse,
  CatalogsPayload,
  CelestialBodyItem,
  ComparisonPayload,
  ContinentOverviewPayload,
  CountryDetailPayload,
  CountrySummaryItem,
  EasterEggItem,
  GlobalOverviewPayload,
  HealthStatus,
  SchemaBrowsePayload,
  SchemaTableSummary,
  UserDashboardPayload,
} from '../types/api'

export class ApiClientError extends Error {
  status: number
  retryAfterSeconds?: number

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  const payload = (await res.json().catch(() => ({
    ok: false,
    error: `Error HTTP ${res.status}`,
  }))) as ApiEnvelope<T> | ApiErrorResponse

  if (!res.ok || !payload.ok) {
    const errPayload = payload as ApiErrorResponse
    throw new ApiClientError(
      errPayload.error || `Error HTTP ${res.status}`,
      res.status,
      errPayload.retryAfterSeconds,
    )
  }

  const queries = [payload.sqlTelemetry, ...(payload.extraQueries ?? [])].filter(Boolean)
  if (queries.length > 0) {
    useAppStore.getState().pushSqlTelemetry(queries)
  }

  return payload.data
}

export function fetchHealth() {
  return apiFetch<HealthStatus>('/api/health')
}

export function fetchCatalogs() {
  return apiFetch<CatalogsPayload>('/api/catalogs')
}

export function fetchGlobalOverview(year?: number) {
  const query = year ? `?year=${encodeURIComponent(year)}` : ''
  return apiFetch<GlobalOverviewPayload>(`/api/global/overview${query}`)
}

export function fetchContinentOverview(key: string) {
  return apiFetch<ContinentOverviewPayload>(`/api/continents/${encodeURIComponent(key)}`)
}

export function fetchCountriesIndex() {
  return apiFetch<CountrySummaryItem[]>('/api/countries')
}

export function fetchCountryDetail(key: string) {
  return apiFetch<CountryDetailPayload>(`/api/countries/${encodeURIComponent(key)}`)
}

export function fetchComparison(params: {
  type: ComparisonPayload['type']
  a: string
  b: string
  indicator?: string
  from?: number
  to?: number
  entity?: string
}) {
  const qs = new URLSearchParams({
    type: params.type,
    a: params.a,
    b: params.b,
  })
  if (params.indicator) qs.set('indicator', params.indicator)
  if (params.from) qs.set('from', String(params.from))
  if (params.to) qs.set('to', String(params.to))
  if (params.entity) qs.set('entity', params.entity)
  return apiFetch<ComparisonPayload>(`/api/compare?${qs.toString()}`)
}

export function fetchSolarSystem() {
  return apiFetch<CelestialBodyItem[]>('/api/solar-system')
}

export function fetchCelestialBody(id: string) {
  return apiFetch<{ body: CelestialBodyItem; easterEggs: EasterEggItem[] }>(
    `/api/solar-system/${encodeURIComponent(id)}`,
  )
}

export function fetchEasterEggs() {
  return apiFetch<EasterEggItem[]>('/api/easter-eggs')
}

export interface StationListItem {
  id_estacion: string
  nombre_estacion: string
  codigo_pais: string
  nombre_pais: string
  tipo_fuente: string
  estado_operativo: string
  es_sincronizable_live: boolean
  latitud: number
  longitud: number
}

export function fetchStations() {
  return apiFetch<StationListItem[]>('/api/stations')
}

export function syncStationLive(stationId: string) {
  return apiFetch<{
    station: { id_estacion: string; nombre_estacion: string }
    syncedAt: string
    upsertedCount: number
    readings: Array<{
      id_registro: number
      id_estacion: string
      id_contaminante: number
      fecha_hora: string
      valor_medido: number
      origen_registro: string
    }>
  }>(`/api/stations/${encodeURIComponent(stationId)}/sync`, {
    method: 'POST',
  })
}

export function fetchUserDashboard(userId: number) {
  return apiFetch<UserDashboardPayload>(`/api/users/${userId}/dashboard`)
}

export function addUserSubscription(
  userId: number,
  stationId: string,
  notificacionesActivas = true,
) {
  return apiFetch<{
    id_usuario: number
    id_estacion: string
    notificaciones_activas: boolean
    fecha_agregado: string
  }>(`/api/users/${userId}/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id_estacion: stationId,
      notificaciones_activas: notificacionesActivas,
    }),
  })
}

export function toggleUserSubscription(
  userId: number,
  stationId: string,
  notificacionesActivas: boolean,
) {
  return apiFetch<{
    id_usuario: number
    id_estacion: string
    notificaciones_activas: boolean
  }>(`/api/users/${userId}/subscriptions/${encodeURIComponent(stationId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notificaciones_activas: notificacionesActivas }),
  })
}

export function removeUserSubscription(userId: number, stationId: string) {
  return apiFetch<{ id_usuario: number; id_estacion: string }>(
    `/api/users/${userId}/subscriptions/${encodeURIComponent(stationId)}`,
    { method: 'DELETE' },
  )
}

export function saveUserComparison(
  userId: number,
  payload: {
    titulo_comparacion: string
    tipo_comparacion: ComparisonPayload['type']
    entidad_a: string
    entidad_b: string
    id_indicador?: number | null
    anio_inicio?: number | null
    anio_fin?: number | null
  },
) {
  return apiFetch<{ id_comparacion: number; titulo_comparacion: string }>(
    `/api/users/${userId}/comparisons`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  )
}

export function deleteUserComparison(userId: number, compId: number) {
  return apiFetch<{ id_comparacion: number }>(
    `/api/users/${userId}/comparisons/${compId}`,
    { method: 'DELETE' },
  )
}

export function resetDemoState() {
  return apiFetch<{
    resetCompleted: boolean
    removedSubscriptions: number
    removedComparisons: number
    removedManualReadings: number
    restoredBaseSubscriptions: number
  }>('/api/demo/reset', {
    method: 'POST',
  })
}

export function runAcademicQuery(
  slug: string,
  params?: Record<string, string | number>,
) {
  const qs = params
    ? `?${new URLSearchParams(
        Object.entries(params).map(([k, v]) => [k, String(v)]),
      ).toString()}`
    : ''
  return apiFetch<AcademicQueryPayload>(
    `/api/academic/queries/${encodeURIComponent(slug)}${qs}`,
  )
}

export function fetchSchemaTables() {
  return apiFetch<SchemaTableSummary[]>('/api/schema/tables')
}

export function browseSchemaObject(name: string, limit = 20, offset = 0) {
  return apiFetch<SchemaBrowsePayload>(
    `/api/schema/browse/${encodeURIComponent(name)}?limit=${limit}&offset=${offset}`,
  )
}
