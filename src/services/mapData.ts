import type { GeoJsonObject } from 'geojson'

export type RegionProperties = {
  ADMIN: string
  CONTINENT: string
  CONTINENT_GEOJSON: string
  ISO3: string | null
  SUBREGION_LABEL?: string
  [key: string]: unknown
}

export type CountryFeature = {
  type: 'Feature'
  properties: RegionProperties
  geometry: unknown
}

export type CountryCollection = GeoJsonObject & {
  features: CountryFeature[]
}

const GEO_URL =
  'https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson'

let cachedData: CountryCollection | null = null

function resolveIso3(props: Record<string, unknown>): string | null {
  const candidates = [props.ISO_A3, props.ISO_A3_EH, props.ADM0_A3]
  for (const raw of candidates) {
    if (typeof raw === 'string') {
      const code = raw.trim().toUpperCase()
      if (/^[A-Z]{3}$/.test(code) && code !== '-99') {
        return code
      }
    }
  }
  return null
}

export async function fetchCountriesData(): Promise<CountryCollection> {
  if (cachedData) return cachedData

  const res = await fetch(GEO_URL)
  if (!res.ok) throw new Error(`Failed to load country data: ${res.status}`)

  const data = (await res.json()) as CountryCollection

  data.features.forEach((feature) => {
    const props = feature.properties as Record<string, unknown>
    const rawContinent =
      typeof props.CONTINENT === 'string' && props.CONTINENT.trim().length > 0
        ? props.CONTINENT.trim()
        : 'Unknown'
    const adminName = typeof props.ADMIN === 'string' ? props.ADMIN : ''

    feature.properties.ISO3 = resolveIso3(props)
    feature.properties.CONTINENT = rawContinent
    feature.properties.CONTINENT_GEOJSON = rawContinent

    if (
      adminName === 'Russia' ||
      adminName === 'Turkey' ||
      adminName === 'Kazakhstan' ||
      adminName === 'Georgia' ||
      adminName === 'Azerbaijan' ||
      adminName === 'Armenia'
    ) {
      feature.properties.SUBREGION_LABEL = 'Eurasia (Transcontinental)'
    } else if (adminName === 'Egypt') {
      feature.properties.SUBREGION_LABEL = 'Africa / Asia (Transcontinental)'
    } else if (
      ['Belize', 'Costa Rica', 'El Salvador', 'Guatemala', 'Honduras', 'Nicaragua', 'Panama'].includes(
        adminName,
      )
    ) {
      feature.properties.SUBREGION_LABEL = 'Central America'
    } else if (
      [
        'Cuba',
        'Dominican Republic',
        'Haiti',
        'Jamaica',
        'The Bahamas',
        'Bahamas',
        'Trinidad and Tobago',
        'Puerto Rico',
      ].includes(adminName)
    ) {
      feature.properties.SUBREGION_LABEL = 'Caribbean'
    }
  })

  cachedData = data
  return data
}
