import {baseline} from './baseline.js'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { unattended } from './crew.js'

export const worldDir = join(process.env.LOCALAPPDATA || homedir(), 'Remnant', 'district-04')
const ttl = 14000
function valid(s) {
  return (
    s?.version === 1 &&
    s.fleet?.units?.length >= 5 &&
    s.fleet.units.every((u) => u.p?.every(Number.isFinite)) &&
    s.levels?.length === 13 &&
    s.pos?.every(Number.isFinite) &&
    Array.isArray(s.solids) &&
    Number.isFinite(s.fleet.now)
  )
}
export function createWorld(dir = worldDir) {
  mkdirSync(dir, { recursive: true })
  const files = ['world.json', 'previous.json'].map((f) => join(dir, f))
  let db = null,
    slot = 0,
    lastWrite = 0,
    engine = null,
    session = null,
    heartbeat = 0,
    order = -1
  for (const [i, file] of files.entries()) {
    if (!existsSync(file)) continue
    try {
      const candidate = JSON.parse(readFileSync(file, 'utf8'))
      if (!valid(candidate.state)) throw Error('Invalid world format')
      if (!db || candidate.at > db.at) {
        db = candidate
        slot = 1 - i
      }
    } catch (error) {
      console.warn('Cannot load ' + file, error.message)
    }
  }
  if (!db && files.some((f) => existsSync(f)))
    throw Error('No readable world save. Existing files preserved.')
  function flush() {
    if (!db) return
    const dest = files[slot]
    writeFileSync(dest + '.tmp', JSON.stringify(db))
    renameSync(dest + '.tmp', dest)
    slot = 1 - slot
    lastWrite = Date.now()
  }
  // One owner at a time. Offline updates never race with a browser checkpoint.
  function advance(to) {
    if (!db || to <= db.at) return
    if (!engine) {
      db.away ??= baseline(db.state, db.at)
      engine = unattended(db.state)
    }
    let seconds = (to - db.at) / 1000
    while (seconds > 1e-8) {
      const dt = Math.min(0.1, seconds)
      engine.step(dt)
      seconds -= dt
    }
    db.at = to
    db.state.fleet = engine.snapshot()
  }
  function tick() {
    if (!db) return
    const now = Date.now()
    if (session && now - heartbeat <= ttl) return
    session = null
    advance(Math.min(now, db.at + 200000))
    if (now - lastWrite > 10000) flush()
  }
  const timer = setInterval(() => {
    try {
      tick()
    } catch (e) {
      console.error('World tick failed:', e.message)
    }
  }, 1000)
  timer.unref()
  let queue = Promise.resolve()
  async function command({ type, client, seq, state }) {
    if (typeof client !== 'string' || !client || client.length > 96) throw Error('Missing client')
    const time = Date.now()
    if (type === 'open') {
      if (db && (!session || time - heartbeat > ttl)) {
        while (time - db.at > 200000) {
          advance(db.at + 200000)
          await new Promise((resolve) => setImmediate(resolve))
        }
        advance(time)
      }
      session = client
      heartbeat = Date.now()
      order = -1
      engine = null
      if (!db) return { state: null }
      if (db.away && db.at - db.away.at >= 3000) {
        db.report = {
          before: db.away,
          until: db.at,
          after: baseline(db.state, db.at),
          events: db.state.fleet.history.filter((e) => e.t >= db.away.now),
        }
      }
      const show = !!db.away && db.at - db.away.at >= 3000
      db.away = null
      flush()
      return { state: db.state, report: db.report, show }
    }
    if (type !== 'save' && type !== 'leave') throw Error('Unknown command')
    if (client !== session) return { replaced: true }
    if (!Number.isSafeInteger(seq) || seq <= order) return { stale: true }
    if (!valid(state)) throw Error('Invalid checkpoint')
    order = seq
    heartbeat = time
    db = { state, at: time, report: db?.report, away: null }
    if (type === 'leave') {
      session = null
      db.away = baseline(state, time)
    }
    flush()
    return { saved: time }
  }
  return {
    handle(input) {
      const result = queue.then(() => command(input))
      queue = result.catch(() => {})
      return result
    },
    close() {
      clearInterval(timer)
      flush()
    },
  }
}

export function installWorld(server, dir, remote = false) {
  let service
  server.httpServer?.once('close', () => service?.close())
  server.middlewares.use('/__remnant', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    try {
      const allowed = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):(5173|4173)$/.test(req.headers.origin)
      if (remote && allowed) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
        if (req.method === 'OPTIONS') {
          res.statusCode = 204
          return res.end()
        }
      }
      if (
        req.method !== 'POST' ||
        !req.headers.origin ||
        (remote ? !allowed : new URL(req.headers.origin).host !== req.headers.host) ||
        !['localhost', '127.0.0.1', '[::1]'].includes(new URL(req.headers.origin).hostname)
      ) {
        res.statusCode = 403
        return res.end('{}')
      }
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 140000) throw Error('Checkpoint too large')
      }
      service ??= createWorld(dir)
      res.end(JSON.stringify(await service.handle(JSON.parse(body))))
    } catch (e) {
      console.error(e)
      res.statusCode = 500
      res.end('{"error":"World unavailable"}')
    }
  })
  // Restore disk state even if the first page has not opened yet.
  if (existsSync(join(dir || worldDir, 'world.json')) || existsSync(join(dir || worldDir, 'previous.json')))
    service = createWorld(dir)
}

export function startWorld() {
  const server = createServer()
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') console.error(e)
  })
  server.listen(5187, '127.0.0.1', () => {
    installWorld(
      {
        httpServer: server,
        middlewares: {
          use(path, handler) {
            server.on('request', (req, res) => {
              if (req.url === path) return handler(req, res)
              res.statusCode = 404
              res.end()
            })
          },
        },
      },
      worldDir,
      true,
    )
    console.log('Remnant simulation listening on 127.0.0.1:5187')
  })
  return server
}
