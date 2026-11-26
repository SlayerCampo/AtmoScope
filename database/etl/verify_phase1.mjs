import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const { Pool } = pg
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..', '..')

async function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    const envRaw = await fs.readFile(path.join(ROOT_DIR, '.env'), 'utf8')
    const match = envRaw.match(/^DATABASE_URL=(.+)$/m)
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '')
  } catch {
    // fallback
  }
  return 'postgresql://atmoscope:atmoscope_secret@localhost:5433/atmoscope_db'
}

async function main() {
  const pool = new Pool({ connectionString: await loadDatabaseUrl() })
  try {
    const { rows: tables } = await pool.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `)

    console.log(`\n1) Tablas en public (${tables.length}):`)
    const counts = []
    for (const { tablename } of tables) {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS total FROM "${tablename}"`)
      counts.push({ tabla: tablename, filas: rows[0].total })
    }
    console.table(counts)

    const { rows: views } = await pool.query(`
      SELECT viewname
      FROM pg_views
      WHERE schemaname = 'public'
      ORDER BY viewname
    `)
    console.log('2) Vistas analiticas:')
    console.table(views)

    const { rows: isoFix } = await pool.query(`
      SELECT p.codigo_pais, p.nombre_pais, p.nombre_geojson, p.poblacion,
             cz.nombre_zona AS capital,
             (SELECT valor FROM medicion_pais mp
              WHERE mp.codigo_pais = p.codigo_pais AND mp.id_indicador = 1
              ORDER BY anio DESC LIMIT 1) AS ultimo_co2_mt
      FROM pais p
      LEFT JOIN ciudad_zona cz ON cz.codigo_pais = p.codigo_pais AND cz.es_capital = TRUE
      WHERE p.codigo_pais IN ('FRA', 'NOR', 'COL')
      ORDER BY p.codigo_pais
    `)
    console.log('3) Verificacion fix -99 Natural Earth (FRA, NOR) + COL:')
    console.table(isoFix)

    const { rows: continental } = await pool.query(`
      SELECT nombre_continente, codigo_indicador, regla_agregacion_continental,
             valor_continental, paises_con_datos
      FROM vw_medicion_continente
      WHERE anio = 2022
        AND codigo_indicador IN ('CO2_ANUAL_MT', 'CO2_PER_CAPITA_T', 'BOSQUE_PCT')
      ORDER BY codigo_indicador, valor_continental DESC
    `)
    console.log('4) Vista continental ponderada (anio 2022):')
    console.table(continental)

    const { rows: excedencias } = await pool.query(`
      SELECT estacion, pais, contaminante, valor_medido, limite_peligroso_oms,
             exceso_sobre_norma, origen_registro
      FROM vw_excedencias_oms
      ORDER BY exceso_sobre_norma DESC
      LIMIT 5
    `)
    console.log('5) Top 5 excedencias OMS (vw_excedencias_oms):')
    console.table(excedencias)

    const { rows: auditUsers } = await pool.query(`
      SELECT username, rol, id_estacion, nombre_estacion
      FROM vw_auditoria_usuarios_estaciones
    `)
    console.log('6) Auditoria LEFT JOIN usuarios vs estaciones:')
    console.table(auditUsers)

    // Prueba de UPSERT (ON CONFLICT DO UPDATE) en registro_calidad
    const testDate = '2026-11-24T00:00:00.000Z'
    await pool.query(
      `INSERT INTO registro_calidad (id_estacion, id_contaminante, fecha_hora, valor_medido, origen_registro)
       VALUES ('COLBOG001', 1, $1, 19.50, 'MANUAL_DEMO')
       ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO UPDATE SET
         valor_medido = EXCLUDED.valor_medido`,
      [testDate],
    )
    const { rows: upsertRes } = await pool.query(
      `INSERT INTO registro_calidad (id_estacion, id_contaminante, fecha_hora, valor_medido, origen_registro)
       VALUES ('COLBOG001', 1, $1, 21.75, 'MANUAL_DEMO')
       ON CONFLICT (id_estacion, id_contaminante, fecha_hora) DO UPDATE SET
         valor_medido = EXCLUDED.valor_medido
       RETURNING id_registro, id_estacion, valor_medido, origen_registro`,
      [testDate],
    )
    console.log('7) Prueba ON CONFLICT DO UPDATE (UPSERT):')
    console.table(upsertRes)
    await pool.query(
      `DELETE FROM registro_calidad WHERE id_estacion = 'COLBOG001' AND id_contaminante = 1 AND fecha_hora = $1 AND origen_registro = 'MANUAL_DEMO'`,
      [testDate],
    )
  } finally {
    await pool.end()
  }
}

main()
