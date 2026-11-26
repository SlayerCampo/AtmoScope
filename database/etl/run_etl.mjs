import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..', '..')
const CACHE_DIR = path.join(__dirname, 'cache')

const ALLOWED_HISTORICAL_DECADES = new Set([
  1850, 1880, 1900, 1910, 1920, 1930, 1940, 1950,
])

const CONTINENT_BY_TEXT = new Map([
  ['north america', 1],
  ['central america', 1],
  ['caribbean', 1],
  ['south america', 2],
  ['europe', 3],
  ['asia', 4],
  ['africa', 5],
  ['oceania', 6],
  ['australia', 6],
  ['antarctica', 7],
])

const INDICATOR_IDS = {
  CO2_ANUAL_MT: 1,
  CO2_PER_CAPITA_T: 2,
  GHG_TOTAL_MT: 3,
  TEMP_CAMBIO_GHG_C: 4,
  ENERGIA_RENOVABLE_PCT: 5,
  BOSQUE_PCT: 6,
  TEMP_ANOMALIA_GLOBAL_C: 7,
  CO2_ATMOSFERICO_PPM: 8,
}

const POLLUTANT_IDS = {
  pm2_5: 1,
  pm10: 2,
  ozone: 3,
  nitrogen_dioxide: 4,
  sulphur_dioxide: 5,
  carbon_monoxide: 6,
}

function parseEnvValue(raw, key) {
  const match = raw.match(new RegExp(`^${key}=(.+)$`, 'm'))
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : undefined
}

async function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    const envRaw = await fs.readFile(path.join(ROOT_DIR, '.env'), 'utf8')
    const url = parseEnvValue(envRaw, 'DATABASE_URL')
    if (url) return url
  } catch {
    // fallback al puerto local de Docker
  }
  return 'postgresql://atmoscope:atmoscope_secret@localhost:5433/atmoscope_db'
}

async function fetchWithCache(cacheName, url) {
  await fs.mkdir(CACHE_DIR, { recursive: true })
  const cachePath = path.join(CACHE_DIR, cacheName)
  try {
    const cached = await fs.readFile(cachePath, 'utf8')
    if (cached.length > 0) {
      console.log(`[cache] ${cacheName}`)
      return cached
    }
  } catch {
    // Descargar si no esta en cache
  }

  console.log(`[fetch] ${url}`)
  const res = await fetch(url, {
    headers: { 'User-Agent': 'AtmoScope-ETL/1.0 (academic-project)' },
  })
  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al descargar ${url}`)
  }
  const text = await res.text()
  await fs.writeFile(cachePath, text, 'utf8')
  return text
}

function parseCsvLine(line) {
  const fields = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  fields.push(current)
  return fields
}

function resolveGeoJsonIso3(props) {
  const candidates = [props?.ISO_A3, props?.ISO_A3_EH, props?.ADM0_A3]
  for (const code of candidates) {
    if (typeof code === 'string') {
      const clean = code.trim().toUpperCase()
      if (/^[A-Z]{3}$/.test(clean) && clean !== '-99') {
        return clean
      }
    }
  }
  return null
}

function resolveContinentId(countryRecord, geoProps) {
  const region = (countryRecord?.region || '').toLowerCase()
  const subregion = (countryRecord?.subregion || '').toLowerCase()
  const geoContinent = (geoProps?.CONTINENT || '').toLowerCase()

  if (region === 'americas') {
    return subregion.includes('south') ? 2 : 1
  }
  if (CONTINENT_BY_TEXT.has(region)) return CONTINENT_BY_TEXT.get(region)
  if (CONTINENT_BY_TEXT.has(geoContinent)) return CONTINENT_BY_TEXT.get(geoContinent)
  if (subregion.includes('antarctic')) return 7
  return 4
}

function shouldKeepYear(year) {
  return (year >= 1960 && year <= 2026) || ALLOWED_HISTORICAL_DECADES.has(year)
}

async function upsertCountriesAndCapitals(client) {
  const [geoRaw, countriesRaw, popRaw] = await Promise.all([
    fetchWithCache(
      'ne_110m_admin_0_countries.geojson',
      'https://raw.githubusercontent.com/vasturiano/react-globe.gl/master/example/datasets/ne_110m_admin_0_countries.geojson',
    ),
    fetchWithCache(
      'mledoze_countries.json',
      'https://raw.githubusercontent.com/mledoze/countries/master/countries.json',
    ),
    fetchWithCache(
      'wb_population_2020_2024.json',
      'https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000&date=2020:2024',
    ),
  ])

  const geoJson = JSON.parse(geoRaw)
  const mledozeList = JSON.parse(countriesRaw)
  const wbPopJson = JSON.parse(popRaw)

  const latestPopByIso3 = new Map()
  for (const row of wbPopJson?.[1] || []) {
    const iso3 = row?.countryiso3code
    const year = Number(row?.date)
    if (iso3 && /^[A-Z]{3}$/.test(iso3) && row.value !== null) {
      const prev = latestPopByIso3.get(iso3)
      if (!prev || year > prev.year) {
        latestPopByIso3.set(iso3, { year, value: Math.round(Number(row.value)) })
      }
    }
  }

  const geoByIso3 = new Map()
  for (const feature of geoJson.features || []) {
    const props = feature?.properties || {}
    const iso3 = resolveGeoJsonIso3(props)
    if (iso3 && !geoByIso3.has(iso3)) {
      geoByIso3.set(iso3, props)
    }
  }

  const mledozeByIso3 = new Map()
  for (const item of mledozeList) {
    if (item?.cca3 && /^[A-Z]{3}$/.test(item.cca3)) {
      mledozeByIso3.set(item.cca3, item)
    }
  }

  const countryRows = []
  const capitalRows = []
  const usedNames = new Set()
  const usedIso2 = new Set()

  const allIso3 = new Set([...geoByIso3.keys(), ...mledozeByIso3.keys()])
  for (const iso3 of allIso3) {
    const m = mledozeByIso3.get(iso3)
    const g = geoByIso3.get(iso3)
    // Priorizar paises soberanos o presentes en el GeoJSON principal
    if (!g && m && m.independent === false && iso3 !== 'ATA') continue

    const rawName =
      m?.translations?.spa?.common ||
      m?.name?.common ||
      g?.NAME_ES ||
      g?.ADMIN ||
      iso3
    const nombrePais = usedNames.has(rawName) ? `${rawName} (${iso3})` : rawName
    usedNames.add(nombrePais)

    let iso2 =
      m?.cca2 && /^[A-Z]{2}$/.test(m.cca2) && !usedIso2.has(m.cca2)
        ? m.cca2
        : null
    if (iso2) usedIso2.add(iso2)

    const idContinente = resolveContinentId(m, g)
    const lat = Array.isArray(m?.latlng) ? Number(m.latlng[0]) : null
    const lng = Array.isArray(m?.latlng) ? Number(m.latlng[1]) : null
    const pop = latestPopByIso3.get(iso3)?.value ?? (m?.area > 0 && iso3 === 'ATA' ? 1000 : null)
    const area = m?.area && Number(m.area) > 0 ? Number(m.area) : null
    const subregion = m?.subregion || m?.region || g?.SUBREGION || null
    const nombreGeojson = g?.ADMIN || null

    countryRows.push({
      codigo_pais: iso3,
      codigo_iso2: iso2,
      nombre_pais: nombrePais,
      nombre_geojson: nombreGeojson,
      id_continente: idContinente,
      subregion,
      latitud_centro: Number.isFinite(lat) ? lat : null,
      longitud_centro: Number.isFinite(lng) ? lng : null,
      poblacion: pop,
      area_km2: area,
    })

    const capitalName = Array.isArray(m?.capital) && m.capital[0] ? String(m.capital[0]).trim() : null
    const capLatLng = m?.capitalInfo?.latlng
    const fallbackLatLng = Array.isArray(m?.latlng) ? m.latlng : null
    const resolvedCapLatLng =
      Array.isArray(capLatLng) && capLatLng.length === 2 ? capLatLng : fallbackLatLng
    if (
      capitalName &&
      Array.isArray(resolvedCapLatLng) &&
      resolvedCapLatLng.length === 2 &&
      Number.isFinite(Number(resolvedCapLatLng[0])) &&
      Number.isFinite(Number(resolvedCapLatLng[1]))
    ) {
      capitalRows.push({
        codigo_pais: iso3,
        nombre_zona: capitalName,
        latitud: Number(resolvedCapLatLng[0]),
        longitud: Number(resolvedCapLatLng[1]),
        poblacion_aprox: null,
        clima_predominante: subregion || 'No especificado',
        descripcion: `Capital oficial de ${nombrePais}.`,
      })
    }
  }

  for (const row of countryRows) {
    await client.query(
      `
      INSERT INTO pais (
        codigo_pais, codigo_iso2, nombre_pais, nombre_geojson, id_continente,
        subregion, latitud_centro, longitud_centro, poblacion, area_km2,
        monitoreo_activo, es_pais_prioritario
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE, FALSE)
      ON CONFLICT (codigo_pais) DO UPDATE SET
        codigo_iso2 = COALESCE(pais.codigo_iso2, EXCLUDED.codigo_iso2),
        nombre_geojson = COALESCE(EXCLUDED.nombre_geojson, pais.nombre_geojson),
        id_continente = EXCLUDED.id_continente,
        subregion = COALESCE(EXCLUDED.subregion, pais.subregion),
        latitud_centro = COALESCE(EXCLUDED.latitud_centro, pais.latitud_centro),
        longitud_centro = COALESCE(EXCLUDED.longitud_centro, pais.longitud_centro),
        poblacion = COALESCE(EXCLUDED.poblacion, pais.poblacion),
        area_km2 = COALESCE(EXCLUDED.area_km2, pais.area_km2),
        es_pais_prioritario = pais.es_pais_prioritario OR EXCLUDED.es_pais_prioritario
      `,
      [
        row.codigo_pais,
        row.codigo_iso2,
        row.nombre_pais,
        row.nombre_geojson,
        row.id_continente,
        row.subregion,
        row.latitud_centro,
        row.longitud_centro,
        row.poblacion,
        row.area_km2,
      ],
    )
  }

  for (const cap of capitalRows) {
    // Evitar duplicar si el pais ya tiene una capital curada en 03_seed_curado.sql
    const existingCap = await client.query(
      `SELECT id_zona FROM ciudad_zona WHERE codigo_pais = $1 AND es_capital = TRUE LIMIT 1`,
      [cap.codigo_pais],
    )
    if (existingCap.rowCount === 0) {
      await client.query(
        `
        INSERT INTO ciudad_zona (
          codigo_pais, nombre_zona, tipo_zona, es_capital, latitud, longitud,
          poblacion_aprox, clima_predominante, descripcion
        )
        VALUES ($1, $2, 'CAPITAL', TRUE, $3, $4, $5, $6, $7)
        ON CONFLICT (codigo_pais, nombre_zona) DO NOTHING
        `,
        [
          cap.codigo_pais,
          cap.nombre_zona,
          cap.latitud,
          cap.longitud,
          cap.poblacion_aprox,
          cap.clima_predominante,
          cap.descripcion,
        ],
      )
    }
  }

  console.log(`[db] Paises actualizados/insertados: ${countryRows.length}, capitales procesadas: ${capitalRows.length}`)
  return new Set(countryRows.map((c) => c.codigo_pais))
}

async function batchInsertMedicionPais(client, rows) {
  const BATCH_SIZE = 2500
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE)
    const codes = chunk.map((r) => r.codigo_pais)
    const inds = chunk.map((r) => r.id_indicador)
    const years = chunk.map((r) => r.anio)
    const vals = chunk.map((r) => r.valor)
    await client.query(
      `
      INSERT INTO medicion_pais (codigo_pais, id_indicador, anio, valor)
      SELECT * FROM UNNEST($1::char(3)[], $2::smallint[], $3::smallint[], $4::numeric[])
      ON CONFLICT (codigo_pais, id_indicador, anio) DO UPDATE SET
        valor = EXCLUDED.valor
      `,
      [codes, inds, years, vals],
    )
  }
}

async function batchInsertMedicionGlobal(client, rows) {
  if (rows.length === 0) return
  const inds = rows.map((r) => r.id_indicador)
  const years = rows.map((r) => r.anio)
  const vals = rows.map((r) => r.valor)
  await client.query(
    `
    INSERT INTO medicion_global (id_indicador, anio, valor)
    SELECT * FROM UNNEST($1::smallint[], $2::smallint[], $3::numeric[])
    ON CONFLICT (id_indicador, anio) DO UPDATE SET
      valor = EXCLUDED.valor
    `,
    [inds, years, vals],
  )
}

async function loadOwidData(client, validIso3Set) {
  const csvRaw = await fetchWithCache(
    'owid-co2-data.csv',
    'https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv',
  )
  const lines = csvRaw.split(/\r?\n/)
  const header = parseCsvLine(lines[0])
  const idx = {
    country: header.indexOf('country'),
    iso: header.indexOf('iso_code'),
    year: header.indexOf('year'),
    co2: header.indexOf('co2'),
    co2Pc: header.indexOf('co2_per_capita'),
    ghg: header.indexOf('total_ghg'),
    tempGhg: header.indexOf('temperature_change_from_ghg'),
  }

  const countryMap = new Map()
  const globalMap = new Map()

  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (!line) continue
    const cols = parseCsvLine(line)
    const countryName = (cols[idx.country] || '').trim()
    const iso = (cols[idx.iso] || '').trim().toUpperCase()
    const year = Number(cols[idx.year])
    if (!Number.isInteger(year) || !shouldKeepYear(year)) continue

    const metrics = [
      [INDICATOR_IDS.CO2_ANUAL_MT, cols[idx.co2]],
      [INDICATOR_IDS.CO2_PER_CAPITA_T, cols[idx.co2Pc]],
      [INDICATOR_IDS.GHG_TOTAL_MT, cols[idx.ghg]],
      [INDICATOR_IDS.TEMP_CAMBIO_GHG_C, cols[idx.tempGhg]],
    ]

    if (iso === 'OWID_WRL' || countryName === 'World') {
      for (const [indId, rawVal] of metrics) {
        const val = Number(rawVal)
        if (rawVal !== '' && Number.isFinite(val)) {
          globalMap.set(`${indId}:${year}`, { id_indicador: indId, anio: year, valor: val })
        }
      }
      continue
    }

    // Filtrar estrictamente agregados OWID_* y validar que exista en pais
    if (!/^[A-Z]{3}$/.test(iso) || !validIso3Set.has(iso)) continue

    for (const [indId, rawVal] of metrics) {
      const val = Number(rawVal)
      if (rawVal !== '' && Number.isFinite(val)) {
        countryMap.set(`${iso}:${indId}:${year}`, {
          codigo_pais: iso,
          id_indicador: indId,
          anio: year,
          valor: val,
        })
      }
    }
  }

  const countryRows = Array.from(countryMap.values())
  const globalRows = Array.from(globalMap.values())
  await batchInsertMedicionPais(client, countryRows)
  await batchInsertMedicionGlobal(client, globalRows)
  console.log(`[db] OWID cargado -> medicion_pais: ${countryRows.length}, medicion_global: ${globalRows.length}`)
}

async function loadWorldBankIndicators(client, validIso3Set) {
  const indicators = [
    {
      cache: 'wb_forest_pct_1990_2024.json',
      url: 'https://api.worldbank.org/v2/country/all/indicator/AG.LND.FRST.ZS?format=json&per_page=20000&date=1990:2024',
      idIndicador: INDICATOR_IDS.BOSQUE_PCT,
    },
    {
      cache: 'wb_renewable_pct_1990_2024.json',
      url: 'https://api.worldbank.org/v2/country/all/indicator/EG.FEC.RNEW.ZS?format=json&per_page=20000&date=1990:2024',
      idIndicador: INDICATOR_IDS.ENERGIA_RENOVABLE_PCT,
    },
  ]

  const countryMap = new Map()
  const globalMap = new Map()

  for (const ind of indicators) {
    const raw = await fetchWithCache(ind.cache, ind.url)
    const parsed = JSON.parse(raw)
    for (const row of parsed?.[1] || []) {
      const iso3 = (row?.countryiso3code || '').trim().toUpperCase()
      const year = Number(row?.date)
      const val = Number(row?.value)
      if (row?.value === null || !Number.isInteger(year) || !Number.isFinite(val)) continue

      if (iso3 === 'WLD') {
        globalMap.set(`${ind.idIndicador}:${year}`, {
          id_indicador: ind.idIndicador,
          anio: year,
          valor: val,
        })
      } else if (/^[A-Z]{3}$/.test(iso3) && validIso3Set.has(iso3)) {
        countryMap.set(`${iso3}:${ind.idIndicador}:${year}`, {
          codigo_pais: iso3,
          id_indicador: ind.idIndicador,
          anio: year,
          valor: val,
        })
      }
    }
  }

  const countryRows = Array.from(countryMap.values())
  const globalRows = Array.from(globalMap.values())
  await batchInsertMedicionPais(client, countryRows)
  await batchInsertMedicionGlobal(client, globalRows)
  console.log(`[db] Banco Mundial cargado -> medicion_pais: ${countryRows.length}, medicion_global: ${globalRows.length}`)
}

async function loadGlobalNasaAndNoaa(client) {
  const [tempCsv, co2Csv] = await Promise.all([
    fetchWithCache(
      'global_temp_annual.csv',
      'https://raw.githubusercontent.com/datasets/global-temp/master/data/annual.csv',
    ),
    fetchWithCache(
      'noaa_mauna_loa_co2_annual.csv',
      'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv',
    ),
  ])

  const globalRows = []

  for (const line of tempCsv.split(/\r?\n/).slice(1)) {
    if (!line) continue
    const [source, yearRaw, meanRaw] = parseCsvLine(line)
    if (source !== 'GISTEMP') continue
    const year = Number(yearRaw)
    const val = Number(meanRaw)
    if (Number.isInteger(year) && Number.isFinite(val) && (year >= 1960 || ALLOWED_HISTORICAL_DECADES.has(year))) {
      globalRows.push({
        id_indicador: INDICATOR_IDS.TEMP_ANOMALIA_GLOBAL_C,
        anio: year,
        valor: val,
      })
    }
  }

  for (const line of co2Csv.split(/\r?\n/)) {
    if (!line || line.startsWith('#') || line.startsWith('year,')) continue
    const [yearRaw, meanRaw] = line.split(',')
    const year = Number(yearRaw)
    const val = Number(meanRaw)
    if (Number.isInteger(year) && Number.isFinite(val)) {
      globalRows.push({
        id_indicador: INDICATOR_IDS.CO2_ATMOSFERICO_PPM,
        anio: year,
        valor: val,
      })
    }
  }

  await batchInsertMedicionGlobal(client, globalRows)
  console.log(`[db] NASA GISTEMP + NOAA Mauna Loa cargados -> medicion_global: ${globalRows.length}`)
}

async function syncInitialOpenMeteoStations(client) {
  const { rows: stations } = await client.query(
    `SELECT id_estacion, nombre_estacion, latitud, longitud
     FROM estacion
     WHERE es_sincronizable_live = TRUE AND estado_operativo <> 'INACTIVA'
     ORDER BY id_estacion`,
  )

  let insertedCount = 0
  for (const st of stations) {
    const url =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${st.latitud}` +
      `&longitude=${st.longitud}` +
      `&current=pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide`
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'AtmoScope-ETL/1.0' },
      })
      if (!res.ok) continue
      const payload = await res.json()
      const current = payload?.current
      if (!current?.time) continue
      const timestamp = new Date(current.time.endsWith('Z') ? current.time : `${current.time}:00Z`)
      if (Number.isNaN(timestamp.getTime())) continue

      for (const [metricKey, pollutantId] of Object.entries(POLLUTANT_IDS)) {
        const value = Number(current[metricKey])
        if (current[metricKey] === null || current[metricKey] === undefined || !Number.isFinite(value) || value < 0) {
          continue
        }
        await client.query(
          `
          INSERT INTO registro_calidad (id_estacion, id_contaminante, fecha_hora, valor_medido, origen_registro)
          VALUES ($1, $2, $3, $4, 'OPEN_METEO_LIVE')
          ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO UPDATE SET
            valor_medido = EXCLUDED.valor_medido,
            origen_registro = EXCLUDED.origen_registro
          `,
          [st.id_estacion, pollutantId, timestamp.toISOString(), value],
        )
        insertedCount += 1
      }
    } catch (err) {
      console.warn(`[warn] Open-Meteo fallo para ${st.id_estacion}: ${err.message}`)
    }
  }

  console.log(`[db] Open-Meteo sincronizado en vivo -> lecturas upsertadas: ${insertedCount}`)
}

async function main() {
  const databaseUrl = await loadDatabaseUrl()
  const pool = new Pool({ connectionString: databaseUrl })
  const client = await pool.connect()

  try {
    console.log('=== AtmoScope ETL (Fase 1) ===')
    await client.query('BEGIN')
    const validIso3Set = await upsertCountriesAndCapitals(client)
    await loadOwidData(client, validIso3Set)
    await loadWorldBankIndicators(client, validIso3Set)
    await loadGlobalNasaAndNoaa(client)
    await syncInitialOpenMeteoStations(client)
    await client.query('COMMIT')
    console.log('=== ETL completado con exito ===')
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('[error] ETL revertido:', error)
    process.exitCode = 1
  } finally {
    client.release()
    await pool.end()
  }
}

main()
