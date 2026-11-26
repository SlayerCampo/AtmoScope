import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import type {
  ApiEnvelope,
  SqlClauseBadge,
  SqlOperationType,
  SqlTelemetry,
} from '../src/types/api.js'

const { Pool, types } = pg

// Parsear NUMERIC/DECIMAL (OID 1700) y BIGINT (OID 20) como numeros JS
types.setTypeParser(1700, (value) => (value === null ? null : Number.parseFloat(value)))
types.setTypeParser(20, (value) => (value === null ? null : Number(value)))

function loadEnvFallback() {
  if (process.env.DATABASE_URL) return
  try {
    const envPath = path.resolve(process.cwd(), '.env')
    if (!fs.existsSync(envPath)) return
    const raw = fs.readFileSync(envPath, 'utf8')
    const match = raw.match(/^DATABASE_URL=(.+)$/m)
    if (match) {
      process.env.DATABASE_URL = match[1].trim().replace(/^['"]|['"]$/g, '')
    }
  } catch {
    // Usar fallback local si no existe .env
  }
}

loadEnvFallback()

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://atmoscope:atmoscope_secret@localhost:5433/atmoscope_db'

const isLocalHost =
  connectionString.includes('localhost') ||
  connectionString.includes('127.0.0.1')

const globalForPg = globalThis as unknown as {
  __atmoscopePool?: pg.Pool
}

export const pool =
  globalForPg.__atmoscopePool ??
  new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
  })

if (!globalForPg.__atmoscopePool) {
  globalForPg.__atmoscopePool = pool
}

function formatSqlValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (value instanceof Date) return `'${value.toISOString()}'`
  if (Array.isArray(value)) {
    const items = value.map((v) => formatSqlValue(v)).join(', ')
    return `ARRAY[${items}]`
  }
  const escaped = String(value).replace(/'/g, "''")
  return `'${escaped}'`
}

function interpolateSql(sql: string, params: unknown[]): string {
  const compactSql = sql.replace(/\s+/g, ' ').trim()
  return compactSql.replace(/\$(\d+)/g, (_match, rawIndex: string) => {
    const idx = Number.parseInt(rawIndex, 10) - 1
    if (idx < 0 || idx >= params.length) return `$${rawIndex}`
    return formatSqlValue(params[idx])
  })
}

export interface TrackQueryOptions {
  endpoint: string
  operation: SqlOperationType
  badges: SqlClauseBadge[]
  tables: string[]
  academicNote: string
  sql: string
  params?: unknown[]
  client?: pg.PoolClient
}

let queryCounter = 0

export class QueryTracker {
  private readonly queries: SqlTelemetry[] = []

  async track<R extends pg.QueryResultRow = Record<string, unknown>>(
    options: TrackQueryOptions,
  ): Promise<R[]> {
    const params = options.params ?? []
    const executor = options.client ?? pool
    const start = performance.now()
    const result = await executor.query<R>(options.sql, params)
    const durationMs = Number((performance.now() - start).toFixed(2))

    queryCounter += 1
    const cleanSql = options.sql.trim()
    const sampleColumns = result.fields ? result.fields.map((f) => f.name) : []
    const sampleRows = result.rows.slice(0, 12) as Array<Record<string, unknown>>

    this.queries.push({
      queryId: `q-${Date.now()}-${queryCounter}`,
      endpoint: options.endpoint,
      operation: options.operation,
      badges: options.badges,
      sql: cleanSql,
      sqlInterpolated: interpolateSql(cleanSql, params),
      params,
      tables: options.tables,
      rowCount: result.rowCount ?? result.rows.length,
      durationMs,
      executedAt: new Date().toISOString(),
      academicNote: options.academicNote,
      sampleColumns,
      sampleRows,
    })

    return result.rows
  }

  recordSynthetic(entry: Omit<SqlTelemetry, 'queryId' | 'executedAt'>) {
    queryCounter += 1
    this.queries.push({
      ...entry,
      queryId: `q-${Date.now()}-${queryCounter}`,
      executedAt: new Date().toISOString(),
    })
  }

  envelope<T>(data: T): ApiEnvelope<T> {
    const primary = this.queries[0] ?? {
      queryId: `q-${Date.now()}-0`,
      endpoint: 'unknown',
      operation: 'SELECT' as const,
      badges: [],
      sql: '-- Sin consultas registradas',
      sqlInterpolated: '-- Sin consultas registradas',
      params: [],
      tables: [],
      rowCount: 0,
      durationMs: 0,
      executedAt: new Date().toISOString(),
      academicNote: 'Operación sin SQL directo.',
    }

    return {
      ok: true,
      data,
      sqlTelemetry: primary,
      extraQueries: this.queries.slice(1),
    }
  }
}
