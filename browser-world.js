import { unattended } from './crew.js'
import { baseline } from './baseline.js'

// Static hosting keeps a separate world per browser origin.
export async function browserWorld(client) {
  const key = 'remnant.district.04',
    owner = key + '.owner'
  localStorage.setItem(owner, client)
  const db = JSON.parse(localStorage.getItem(key) || 'null')
  const now = Date.now()
  let report = db?.report
  const show = !!db && now - db.at >= 3000
  if (show) {
    const before = baseline(db.state, db.at)
    const engine = unattended(db.state)
    let remaining = (now - db.at) / 1000
    while (remaining > 1e-8) {
      const seconds = Math.min(remaining, 30)
      for (let d = seconds; d > 1e-8; d -= 0.1) engine.step(Math.min(0.1, d))
      remaining -= seconds
      if (remaining > 0) await new Promise((r) => setTimeout(r, 0))
    }
    db.state.fleet = engine.snapshot()
    report = {
      before,
      until: now,
      after: baseline(db.state, now),
      events: db.state.fleet.history.filter((e) => e.t >= before.now),
    }
  }
  return (payload) => {
    const { type, state } = JSON.parse(payload)
    if (type === 'open') return { state: db?.state, report, show }
    if (localStorage.getItem(owner) !== client) return { replaced: true }
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), state, report }))
    return { saved: true }
  }
}
