import { spawn } from 'node:child_process'

function spawnCmd(cmd, args) {
  return spawn(cmd, args, {
    shell: true,
    stdio: 'pipe',
    env: process.env,
  })
}

async function waitForUrl(url, timeoutMs = 15_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return res
    } catch {
      // esperar a que arranque el servidor
    }
    await new Promise((r) => setTimeout(r, 350))
  }
  throw new Error(`Timeout esperando ${url}`)
}

async function main() {
  const apiProc = spawnCmd('pnpm', ['dev:api'])
  const webProc = spawnCmd('pnpm', ['exec', 'vite', '--port', '5173', '--host', '127.0.0.1'])

  try {
    await waitForUrl('http://127.0.0.1:3001/api/health')
    await waitForUrl('http://127.0.0.1:5173/')

    const endpoints = [
      'http://127.0.0.1:5173/',
      'http://127.0.0.1:5173/api/health',
      'http://127.0.0.1:5173/api/global/overview?year=2022',
      'http://127.0.0.1:5173/api/countries/FRA',
      'http://127.0.0.1:5173/api/countries/COL',
    ]

    const rows = []
    for (const url of endpoints) {
      const res = await fetch(url)
      const contentType = res.headers.get('content-type') || ''
      let detail = contentType.includes('text/html') ? 'HTML SPA OK' : ''
      if (contentType.includes('application/json')) {
        const json = await res.json()
        detail = `${json.sqlTelemetry?.operation ?? 'N/A'} (${json.sqlTelemetry?.durationMs ?? 0}ms, ${json.sqlTelemetry?.tables?.join(',') ?? ''})`
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`)
      rows.push({ url: url.replace('http://127.0.0.1:5173', ''), status: res.status, detalle: detail })
    }

    console.log('=== Smoke Test Proxy Extremo a Extremo (Vite :5173 -> Hono :3001 -> PG16 :5433) ===')
    console.table(rows)
  } finally {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(apiProc.pid), '/f', '/t'], { stdio: 'ignore' })
      spawn('taskkill', ['/pid', String(webProc.pid), '/f', '/t'], { stdio: 'ignore' })
    } else {
      apiProc.kill('SIGTERM')
      webProc.kill('SIGTERM')
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
