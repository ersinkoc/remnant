import { projects, stageAt, totalSteps } from './settlement.js'
import { tasks } from './crew.js'

const el = (id) => document.getElementById(id)
const number = (n) => Math.round(n).toLocaleString('en-US')
function zone(u) {
  return u.p[2] > 7
    ? 'Assembly Hall'
    : u.p[2] > -8
      ? 'Service Bay'
      : u.p[2] > -20
        ? 'Rail Yard'
        : 'Relay Field'
}
function date(t) {
  return new Date(t).toLocaleString('en-GB', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
function duration(ms) {
  const s = Math.floor(ms / 1000)
  return (
    [
      Math.floor(s / 86400) + 'd',
      (Math.floor(s / 3600) % 24) + 'h',
      (Math.floor(s / 60) % 60) + 'm',
      (s % 60) + 's',
    ]
      .filter((v) => v[0] !== '0')
      .slice(0, 3)
      .join(' ') || '0s'
  )
}
function node(parent, tag, value, cls) {
  const o = document.createElement(tag)
  parent.append(o)
  if (value !== undefined) o.textContent = value
  if (cls) o.className = cls
  return o
}
function drawReport(report, update) {
  const content = el('entries')
  content.replaceChildren()
  if (!report) {
    node(content, 'h2', 'District log')
    node(
      content,
      'p',
      'The first report will appear when you return after leaving the district. Workers remain on duty while Unit 07 is parked.',
    )
    return
  }
  const { before, after, until, events } = report
  node(content, 'h2', 'While you were away')
  node(content, 'p', date(before.at) + ' — ' + date(until) + '  ·  ' + duration(until - before.at), 'dates')
  const stats = node(content, 'div', undefined, 'summary')
  for (const [key, name] of [
    ['collected', 'Parts found'],
    ['recycled', 'Refurbished'],
    ['repaired', 'Repairs'],
    ['charged', 'Charges'],
  ]) {
    const stat = node(stats, 'div')
    node(stat, 'strong', number(after.stats[key] - before.stats[key]))
    node(stat, 'span', name)
  }
  const summary =
    number(after.stats.walked - before.stats.walked) +
    ' m travelled   ·   Loose arms ' +
    before.loose +
    ' → ' +
    after.loose
  node(content, 'p', summary, 'dates')
  const old = before.growth || { done: 0, milestones: [] }
  const growth = after.growth || old
  update.compareFrom(old)
  node(content, 'h3', 'District changes  /  ' + before.units.length + ' → ' + after.units.length + ' workers')
  const completed = growth.milestones.slice(old.milestones.length)
  const changes = node(content, 'div', undefined, 'built')
  function link(index, caption) {
    const button = node(changes, 'button', caption + '  ↗')
    button.onclick = () => {
      el('journal').close()
      update.tour(index)
    }
  }
  for (const item of completed)
    link(
      projects.findIndex((p) => p.name === item.name),
      item.name + ' · ' + (item.unit ? 'online' : 'built') + ' by ' + item.id,
    )
  const current = stageAt(growth.done)
  if (current.p) link(current.index, current.p.name + ' · ' + current.step + '/' + current.p.stages.length)
  if (!changes.children.length) link(0, 'View district')
  node(
    content,
    'p',
    growth.done - old.done + ' stages finished  ·  ' + growth.done + ' of ' + totalSteps + ' stages complete',
    'dates',
  )
  if (after.frontier?.launched) {
    const now = after.frontier.totals,
      old = before.frontier?.totals || {}
    node(content, 'h3', 'Frontier · ' + number(now.regions) + ' regions / ' + number(now.cities) + ' cities')
    const summary = node(
      content,
      'p',
      '+' +
        number(now.robots - (old.robots || 0)) +
        ' new robots   ·   +' +
        number(now.buildings - (old.buildings || 0)) +
        ' structures   ·   +' +
        number(now.ore - (old.ore || 0)) +
        ' ore mined',
      'dates',
    )
    const rescues = after.frontier.rescues
    if (rescues) {
      const increase = (k) => rescues[k] - (before.frontier?.rescues?.[k] || 0)
      const recentCall = rescues.calls?.at(-1)
      if (
        recentCall &&
        recentCall.deadlines[4] > (before.frontier?.age || 0) &&
        recentCall.start <= after.frontier.age
      ) {
        node(content, 'h3', 'Unit 07 · ' + (recentCall.water ? 'Flood rescue' : 'Wind impact'))
        node(
          content,
          'p',
          'City ' +
            recentCall.city +
            ' · ' +
            recentCall.part +
            (recentCall.deadlines[4] <= after.frontier.age
              ? ' replaced · Back in service'
              : ' · Recovery in progress') +
            ' · Crew ' +
            recentCall.crew.join(' / '),
          'dates',
        )
      }
      if (rescues.active || increase('saved')) {
        node(content, 'h3', 'Rescue service')
        node(
          content,
          'p',
          increase('swept') +
            ' swept away · ' +
            increase('falls') +
            ' knocked down · ' +
            increase('saved') +
            ' recovered · ' +
            rescues.active +
            ' active calls',
          'dates',
        )
        for (const row of rescues.history.filter((e) => e.time > (before.frontier?.age || 0)))
          node(
            content,
            'p',
            'City ' +
              row.city +
              ' · Unit ' +
              row.victim +
              ' · ' +
              row.message +
              ' · Team ' +
              row.crew.join(' / '),
            'dates',
          )
        if (rescues.active) {
          const call = node(content, 'button', 'Open rescue dispatch ↗')
          call.onclick = () => {
            el('journal').close()
            update.atlas.showRescue()
          }
        }
      }
    }
    const weather = after.frontier.weather,
      previous = before.frontier?.weather
    if (weather) {
      const delta = (k) => weather[k] - (previous?.[k] || 0)
      if (delta('storms') || delta('floods') || delta('damage') || delta('repaired')) {
        node(content, 'h3', 'Weather and recovery')
        node(
          content,
          'p',
          delta('storms') +
            ' storm alerts · ' +
            delta('floods') +
            ' floods · ' +
            delta('damage') +
            ' sites damaged · ' +
            delta('repaired') +
            ' repaired',
          'dates',
        )
        node(
          content,
          'p',
          delta('lost') +
            ' kWh lost · ' +
            delta('designs') +
            ' defenses built · ' +
            delta('shared') +
            ' adapted · ' +
            delta('prevented') +
            ' losses prevented',
          'dates',
        )
        for (const row of weather.recent.filter((e) => e.time > (before.frontier?.age || 0)).slice(0, 3)) {
          const visit = node(
            content,
            'button',
            'City ' + row.city + ' · Unit ' + row.unit + ' · ' + row.message + ' ↗',
          )
          visit.onclick = () => {
            el('journal').close()
            update.atlas.showWeather(row.city)
          }
        }
      }
    }
    const innovations = after.frontier.evolution,
      oldParts = before.frontier?.evolution
    if (innovations && oldParts && innovations.accepted > oldParts.accepted)
      node(
        content,
        'p',
        number(innovations.accepted - oldParts.accepted) +
          ' new parts · ' +
          number(innovations.inherited - oldParts.inherited) +
          ' derived from other robots · ' +
          number(innovations.rejected - oldParts.rejected) +
          ' trials rejected',
        'dates',
      )
    if (oldParts?.crossings != null && innovations?.crossings > oldParts.crossings)
      node(
        content,
        'p',
        number(innovations.crossings - oldParts.crossings) +
          ' new survey routes · ' +
          number(innovations.adaptations - oldParts.adaptations) +
          ' adapted scout designs',
        'dates',
      )
    const science = update.atlas.researchReport(before.frontier?.age ?? 0, after.frontier.age)
    if (science.discoveries || science.releases) {
      node(
        content,
        'p',
        number(science.discoveries) +
          ' designs discovered · ' +
          number(science.releases) +
          ' models entered production',
        'dates',
      )
      if (science.latest) {
        const recent = science.latest
        const visit = node(content, 'button', recent.place + ' · ' + recent.name + ' ↗')
        visit.onclick = () => {
          el('journal').close()
          update.atlas.showResearch(recent.city)
        }
      }
    }
    const trade = after.frontier.trade
    if (trade?.routes) {
      const prior = before.frontier?.trade
      node(
        content,
        'p',
        number(trade.delivered - (prior?.delivered || 0)) +
          ' deliveries while away · ' +
          number(trade.roads) +
          ' roads · ' +
          number(trade.bridges) +
          ' bridges · ' +
          number(trade.rails) +
          ' rail links',
        'dates',
      )
      const visit = node(content, 'button', 'Follow live freight ↗')
      visit.onclick = () => {
        el('journal').close()
        update.atlas.freightMode()
      }
    }
    const route = node(content, 'div', undefined, 'visits')
    for (const id of [...new Set(after.frontier.events.map((e) => e.id))].slice(0, 4)) {
      const sample = after.frontier.events.find((e) => e.id === id)
      const b = node(route, 'button', sample.text.split('  /  ')[0] + ' ↗')
      b.onclick = () => {
        el('journal').close()
        update.atlas.show(id)
      }
    }
  }
  node(content, 'h3', 'Home worker activity')
  const list = node(content, 'div', undefined, 'workers')
  let filter = null
  const timeline = document.createElement('div')
  function render() {
    timeline.replaceChildren()
    const rows = events.filter(
      (e) => !filter || e.text.startsWith(filter + '  /') || e.text.toLowerCase().includes('unit ' + filter),
    )
    if (!rows.length) node(timeline, 'p', 'No recorded events in this interval.')
    for (const e of rows) {
      const row = node(timeline, 'div')
      node(row, 'time', date(Math.max(before.at, until - (after.now - e.t) * 1000)))
      node(row, 'span', e.text)
    }
  }
  for (const [i, u] of after.units.entries()) {
    const b = before.units[i] || { ...u, p: [0, 0, 11.65], power: 79, dist: 0, counts: {} },
      row = node(list, 'button'),
      left = node(row, 'span')
    node(left, 'b', 'Unit ' + u.id + (before.units[i] ? '' : ' · NEW'))
    node(left, 'small', number(u.dist - b.dist) + ' m · ' + number(b.power) + ' → ' + number(u.power) + '%')
    const right = node(row, 'span')
    const changes = []
    for (const [k, text] of [
      ['deliveries', 'freight runs'],
      ['earned', 'cr earned'],
      ['spent', 'cr spent'],
      ['expeditions', 'expeditions'],
      ['welded', 'stages'],
      ['built', 'units built'],
      ['bundles', 'kits'],
      ['collected', 'collected'],
      ['recycled', 'rebuilt'],
      ['removed', 'removed'],
      ['repaired', 'repairs made'],
      ['received', 'repairs received'],
      ['charged', 'charges'],
      ['failed', 'faults'],
    ]) {
      const count = (u.counts[k] || 0) - (b.counts[k] || 0)
      if (count)
        changes.push(
          number(count) +
            ' ' +
            (count === 1
              ? text
                  .replace('freight runs', 'freight run')
                  .replace('kits', 'kit')
                  .replace('repairs', 'repair')
                  .replace('charges', 'charge')
                  .replace('faults', 'fault')
              : text),
        )
    }
    node(right, 'span', changes.join('  ·  ') || tasks[u.task])
    node(right, 'small', zone(b) + ' → ' + zone(u) + (changes.length ? '  /  ' + tasks[u.task] : ''))
    row.onclick = () => {
      filter = filter === u.id ? null : u.id
      for (const entry of list.children) entry.classList.toggle('active', entry === row && !!filter)
      render()
    }
  }
  node(content, 'h3', 'Recent events  /  Select a worker to filter')
  timeline.className = 'timeline'
  content.append(timeline)
  render()
}

export async function connectJournal(update) {
  const url =
    import.meta.env.DEV && new URLSearchParams(location.search).get('test') === 'storage'
      ? '/__remnant'
      : 'http://127.0.0.1:5187/__remnant'
  const client = crypto.randomUUID()
  const local = import.meta.env.PROD ? await (await import('./browser-world.js')).browserWorld(client) : null
  const status = el('sync')
  let seq = 0,
    ended = false,
    writing = false
  function request(type, state) {
    return JSON.stringify({ type, client, seq: ++seq, state })
  }
  async function post(data) {
    if (local) return local(data)
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: data,
      cache: 'no-store',
    })
    if (!response.ok) throw Error('World server unavailable')
    return response.json()
  }
  const opening = await post(request('open'))
  if (opening.state) update.restore(opening.state)
  drawReport(opening.report, update)
  const panel = el('journal')
  function open() {
    if (panel.open) return
    document.exitPointerLock?.()
    panel.showModal()
    panel.scrollTop = 0
  }
  el('journalButton').onclick = open
  document.addEventListener('keydown', (e) => {
    if (e.code === 'KeyJ' && !e.repeat && !document.querySelector('dialog[open]')) open()
  })
  if (opening.show) open()
  async function save() {
    if (ended || writing) return
    writing = true
    try {
      const reply = await post(request('save', update.save()))
      if (reply.replaced) {
        ended = true
        status.textContent = 'Session moved · Reload'
        status.classList.add('error')
        return
      }
      status.textContent = 'Saved'
      status.classList.remove('error')
    } catch {
      status.textContent = 'Save pending'
      status.classList.add('error')
    } finally {
      writing = false
    }
  }
  function leave() {
    if (ended) return
    ended = true
    const payload = request('leave', update.save())
    if (local) {
      local(payload)
      return
    }
    if (!navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain' }))) {
      fetch(url, { method: 'POST', body: payload, keepalive: true }).catch(() => {})
    }
  }
  window.addEventListener('pagehide', leave)
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save()
  })
  update.checkpoint = save
  setInterval(save, 4000)
  await save()
  return opening.state?.fleet.now || 0
}
