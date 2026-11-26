import { create } from 'zustand'
import type { RegionProperties } from '../services/mapData'
import type {
  CatalogsPayload,
  ComparisonPayload,
  CountrySummaryItem,
  HealthStatus,
  SqlTelemetry,
} from '../types/api'

export type ActivePanel =
  | 'NONE'
  | 'DETAIL'
  | 'TIMELINE'
  | 'COMPARE'
  | 'SQL'
  | 'USER'
  | 'EASTER_EGGS'

export interface FocusPoint {
  lat: number
  lng: number
  label: string
  subtitle?: string
  zoom?: number
}

export interface ComparePreset {
  type?: ComparisonPayload['type']
  a?: string
  b?: string
  indicator?: string
  entity?: string
}

interface AppState {
  // Navegacion y mapa
  viewMode: '3D' | '2D'
  currentPlanet: string
  selectionLevel: 'GLOBAL' | 'CONTINENT' | 'COUNTRY'
  selectedRegionData: RegionProperties | null
  selectedCountryCode: string | null
  selectedContinentKey: string | null
  selectedYear: number
  eventFilter: 'ALL' | 'POSITIVO' | 'NEGATIVO' | 'MIXTO'
  focusPoint: FocusPoint | null

  // Paneles bajo demanda ("Mapa Primero": ninguno abierto por defecto)
  activePanel: ActivePanel
  comparePreset: ComparePreset | null

  // Datos maestros y telemetria SQL en vivo
  health: HealthStatus | null
  healthError: boolean
  catalogs: CatalogsPayload | null
  countriesIndex: CountrySummaryItem[]
  activeDemoUserId: number
  sqlLog: SqlTelemetry[]
  activeSqlId: string | null
  lastSqlToast: SqlTelemetry | null

  // Acciones
  setViewMode: (mode: '3D' | '2D') => void
  setCurrentPlanet: (planet: string) => void
  setSelectionLevel: (level: 'GLOBAL' | 'CONTINENT' | 'COUNTRY') => void
  setSelectedRegionData: (data: RegionProperties | null) => void
  setSelectedYear: (year: number) => void
  setEventFilter: (filter: 'ALL' | 'POSITIVO' | 'NEGATIVO' | 'MIXTO') => void
  setFocusPoint: (point: FocusPoint | null) => void

  openPanel: (panel: ActivePanel) => void
  closePanels: () => void
  openCompareWith: (preset: ComparePreset) => void

  selectCountry: (codeOrName: string, regionProps?: RegionProperties | null) => void
  selectContinent: (continentKey: string, regionProps?: RegionProperties | null) => void
  selectGlobal: () => void

  setHealth: (health: HealthStatus | null, error?: boolean) => void
  setCatalogs: (catalogs: CatalogsPayload | null) => void
  setCountriesIndex: (countries: CountrySummaryItem[]) => void
  setActiveDemoUserId: (userId: number) => void

  pushSqlTelemetry: (items: SqlTelemetry[]) => void
  setActiveSqlId: (id: string | null) => void
  clearSqlLog: () => void
  dismissSqlToast: () => void
}

const MAX_SQL_LOG_ITEMS = 60

export const useAppStore = create<AppState>((set) => ({
  viewMode: '3D',
  currentPlanet: 'Earth',
  selectionLevel: 'GLOBAL',
  selectedRegionData: null,
  selectedCountryCode: null,
  selectedContinentKey: null,
  selectedYear: 2022,
  eventFilter: 'ALL',
  focusPoint: null,

  activePanel: 'NONE',
  comparePreset: null,

  health: null,
  healthError: false,
  catalogs: null,
  countriesIndex: [],
  activeDemoUserId: 1,
  sqlLog: [],
  activeSqlId: null,
  lastSqlToast: null,

  setViewMode: (mode) => set({ viewMode: mode }),
  setCurrentPlanet: (planet) =>
    set((state) => ({
      currentPlanet: planet,
      selectionLevel: planet === 'Earth' ? state.selectionLevel : 'GLOBAL',
    })),
  setSelectionLevel: (level) => set({ selectionLevel: level }),
  setSelectedRegionData: (data) =>
    set({
      selectedRegionData: data,
      selectedCountryCode: data?.ISO3 ?? null,
      selectedContinentKey: data?.CONTINENT_GEOJSON ?? data?.CONTINENT ?? null,
    }),
  setSelectedYear: (year) => set({ selectedYear: year }),
  setEventFilter: (filter) => set({ eventFilter: filter }),
  setFocusPoint: (point) => set({ focusPoint: point }),

  openPanel: (panel) => set({ activePanel: panel }),
  closePanels: () => set({ activePanel: 'NONE' }),
  openCompareWith: (preset) =>
    set({
      comparePreset: preset,
      activePanel: 'COMPARE',
    }),

  selectCountry: (codeOrName, regionProps) =>
    set((state) => {
      const normalized = codeOrName.trim()
      const match = state.countriesIndex.find(
        (c) =>
          c.codigo_pais.toUpperCase() === normalized.toUpperCase() ||
          (c.nombre_geojson && c.nombre_geojson.toLowerCase() === normalized.toLowerCase()) ||
          c.nombre_pais.toLowerCase() === normalized.toLowerCase(),
      )
      const resolvedRegion: RegionProperties | null =
        regionProps ??
        (match
          ? {
              ADMIN: match.nombre_geojson || match.nombre_pais,
              CONTINENT: match.continente_geojson,
              CONTINENT_GEOJSON: match.continente_geojson,
              ISO3: match.codigo_pais,
            }
          : state.selectedRegionData)

      return {
        currentPlanet: 'Earth',
        selectionLevel: 'COUNTRY',
        selectedCountryCode: match?.codigo_pais ?? regionProps?.ISO3 ?? normalized.toUpperCase(),
        selectedContinentKey:
          match?.continente_geojson ??
          regionProps?.CONTINENT_GEOJSON ??
          state.selectedContinentKey,
        selectedRegionData: resolvedRegion,
      }
    }),

  selectContinent: (continentKey, regionProps) =>
    set((state) => ({
      currentPlanet: 'Earth',
      selectionLevel: 'CONTINENT',
      selectedContinentKey: continentKey,
      selectedCountryCode: null,
      selectedRegionData: regionProps ?? state.selectedRegionData,
    })),

  selectGlobal: () =>
    set({
      currentPlanet: 'Earth',
      selectionLevel: 'GLOBAL',
      selectedCountryCode: null,
      selectedContinentKey: null,
      selectedRegionData: null,
      focusPoint: null,
    }),

  setHealth: (health, error = false) => set({ health, healthError: error }),
  setCatalogs: (catalogs) => set({ catalogs }),
  setCountriesIndex: (countries) => set({ countriesIndex: countries }),
  setActiveDemoUserId: (userId) => set({ activeDemoUserId: userId }),

  pushSqlTelemetry: (items) =>
    set((state) => {
      const validItems = items.filter((item) => Boolean(item && item.sql))
      if (validItems.length === 0) return state
      const reversed = [...validItems].reverse()
      const merged = [...reversed, ...state.sqlLog].slice(0, MAX_SQL_LOG_ITEMS)
      const newest = reversed[0]
      return {
        sqlLog: merged,
        activeSqlId: newest.queryId,
        lastSqlToast: newest,
      }
    }),

  setActiveSqlId: (id) => set({ activeSqlId: id }),
  clearSqlLog: () => set({ sqlLog: [], activeSqlId: null, lastSqlToast: null }),
  dismissSqlToast: () => set({ lastSqlToast: null }),
}))
