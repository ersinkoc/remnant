import { profileText, intention } from './careers.js'
import { freightView } from './freight-view.js'
import { goods, ledger, shipment, linkKey, carrierCareer } from './trade.js'
const $ = (id) => document.getElementById(id)
const num = (x) => Math.round(x).toLocaleString('en-US')
export function freight(home, net, fx, select, keys, arrive) {
  const exchange = net.exchange
  let view,
    active = false,
    filter = 'all',
    clock = 0,
    dirty = true
  const city = (id) => net.cities[id - 1]
  const name = (id) => city(id).name.split(' · ')[0] + ' ' + id
  const node = $('freight')
  function candidates() {
    const lines = exchange.lines
    if (filter === 'rail') return lines.filter((l) => l.railAt <= net.age)
    if (filter === 'bridge') return lines.filter((l) => l.bridge)
    if (filter === 'road') return lines.filter((l) => l.railAt > net.age)
    if (filter === 'works')
      return lines.filter((l) => net.age < l.open || (net.age >= l.railAt - 24 && net.age < l.railAt))
    return lines
  }
  function viewLine(l) {
    if (!l) return
    view ??= freightView(home, net, fx)
    view.choose(l)
    keys.clear()
    active = true
    node.hidden = false
    $('atlas').classList.add('shipping')
    $('atlas').classList.remove('expanded')
    dirty = true
    refresh()
  }
  function open(id, specific) {
    filter = 'all'
    const l = exchange.lines[specific - 1]
    if (l) return viewLine(l)
    const lines = exchange.lines
    const score = (v) => {
      const status = shipment(v, net.age)
      return (
        (status.idle ? 0 : 10) +
        (v.a === id || v.b === id ? 4 : 0) +
        (status.status === 'In transit' ? 3 : 0) +
        (v.bridge ? 2 : 0) +
        (status.train ? 1 : 0)
      )
    }
    if (lines.length) viewLine(lines.reduce((a, b) => (score(b) > score(a) ? b : a)))
    else
      $('surveyNews').textContent =
        'No contracts yet. Neighboring settlements must process their deposits first.'
  }
  function close(id) {
    active = false
    node.hidden = true
    $('atlas').classList.remove('shipping')
    keys.clear()
    if (id) select(id)
  }
  function browse(n) {
    const lines = candidates()
    if (!lines.length) return
    const i = lines.indexOf(view.line)
    viewLine(lines[(i + n + lines.length) % lines.length])
  }
  function mode(m) {
    view.setMode(m)
    refresh()
  }
  function refresh() {
    if (!active) return
    const l = view.line,
      age = view.clock,
      leg = shipment(l, age),
      a = city(leg.from),
      b = city(leg.to)
    const stats = ledger(l, age)
    const built = age >= l.open,
      rolling = age >= l.railAt
    const laying = age >= l.railAt - 24 && !rolling
    const works = !built || laying
    const progress = laying ? 1 - (l.railAt - age) / 24 : (age - l.started) / (l.open - l.started)
    $('lineNumber').textContent =
      'LINE ' +
      String(l.id).padStart(3, '0') +
      '   /   ' +
      (rolling ? 'RAIL' : laying ? 'TRACK WORKS' : 'ROAD') +
      (l.bridge ? '  ·  BRIDGE' : '')
    $('lineLive').textContent = view.live ? '● LIVE' : '↺ REPLAY'
    $('lineLive').classList.toggle('replay', !view.live)
    $('lineFrom').textContent = name(leg.from)
    $('lineTo').textContent = name(leg.to)
    $('cargoDetail').textContent = !built
      ? 'Building ' + (l.bridge ? 'river crossing' : 'freight road')
      : leg.idle
        ? 'Orders fulfilled'
        : leg.qty
          ? num(leg.qty - leg.parcelQty) +
            ' × ' +
            goods[leg.type] +
            (leg.parcelType != null
              ? ' + ' + leg.parcelQty + ' × ' + goods[leg.parcelType] + ' · Unit 07'
              : leg.courier
                ? ' · Unit 07'
                : '')
          : 'Empty return'
    $('cargoTime').textContent = leg.status + '  ·  ' + (leg.idle ? 'Standby' : leg.eta + 's')
    $('shipment').textContent =
      'UNIT ' + l.carrier + '   /   ' + (built ? 'FREIGHT ' + leg.number : 'SITE CREW')
    const driver = net.evolution.fit(carrierCareer(l, age), age)
    $('driverProfile').textContent =
      profileText(driver) +
      (driver.invention ? ' · ' + (driver.testing ? 'Testing ' : '') + 'E-' + driver.invention.id : '') +
      ' · ' +
      (leg.qty && !leg.idle ? '+' + driver.pay + ' cr per job · ' : '') +
      intention(driver)
    $('lineProgress').style.width = 100 * (!built ? progress : leg.progress) + '%'
    $('freightSummary').textContent =
      num(stats.delivered) + ' deliveries  ·  ' + num(stats.volume) + ' units received'
    const forecast = l.volume
      ? l.volume + ' units per cycle'
      : l.orders.reduce((v, o) => v + (o?.amount || 0), 0) + ' units ordered'
    $('tradeNeed').textContent = works
      ? (laying ? 'Rail upgrade' : 'Construction') + '  ·  ' + Math.floor(progress * 100) + '%'
      : forecast + (Number.isFinite(l.railAt) && !rolling ? '  ·  Rail planned' : '')
    const balance = stats.receipts[0] - stats.receipts[1]
    $('tradeBalance').textContent = balance
      ? name(balance > 0 ? l.a : l.b) + '  +' + num(Math.abs(balance)) + ' cr'
      : 'Trade balanced'
    $('tradeCause').textContent = leg.qty
      ? (leg.type < 2 ? 'Material shortage' : 'Recurring service demand') + '  /  ' + name(b.id)
      : 'No pending cargo'
    $('tradeStock').textContent =
      'Ore / Si    ' + a.stock[0] + ' / ' + a.stock[1] + '   →   ' + b.stock[0] + ' / ' + b.stock[1]
    if (leg.type >= 2) {
      const balance = exchange.balance(b, age)
      $('tradeStock').textContent =
        goods[leg.type] +
        ': ' +
        num(balance.available[leg.type]) +
        ' stored · ' +
        num(balance.consumed[leg.type]) +
        ' used'
    }
    $('tradeStock').hidden = !view.live && leg.type < 2
    $('replayRail').hidden = l.railAt > net.age
    $('replayTrack').hidden = l.railAt - 24 > net.age
    $('replayRoad').disabled = !!l.regional || net.age < l.open
    $('resumeLine').hidden = view.live
    $('joinLine').hidden = !view.live || !rolling
    $('walkLine').disabled = !built
    $('cabLine').disabled = !built
    $('liveLines').textContent = num(exchange.lines.length) + ' contracts'
    for (const btn of node.querySelectorAll('[data-line-camera]'))
      btn.classList.toggle('active', btn.dataset.lineCamera === view.mode)
    for (const btn of node.querySelectorAll('[data-line-filter]')) {
      const f = btn.dataset.lineFilter
      btn.classList.toggle('active', f === filter)
      btn.disabled =
        f !== 'all' &&
        !exchange.lines.some((v) =>
          f === 'rail'
            ? v.railAt <= net.age
            : f === 'bridge'
              ? v.bridge
              : f === 'road'
                ? v.railAt > net.age
                : net.age < v.open || (net.age >= v.railAt - 24 && net.age < v.railAt),
        )
    }
    if (dirty) {
      $('lineIndex').value = l.id
      dirty = false
    }
    $('lineIndex').max = exchange.lines.length
  }
  for (const btn of node.querySelectorAll('[data-line-camera]'))
    btn.onclick = () => mode(btn.dataset.lineCamera)
  for (const btn of node.querySelectorAll('[data-line-filter]'))
    btn.onclick = () => {
      filter = btn.dataset.lineFilter
      const lines = candidates()
      viewLine(lines.findLast((l) => !shipment(l, net.age).idle) || lines.at(-1))
    }
  $('lineIndex').onchange = () => {
    filter = 'all'
    viewLine(
      exchange.lines[Math.min(exchange.lines.length, Math.max(1, Math.trunc(+$('lineIndex').value))) - 1],
    )
    $('lineIndex').blur()
  }
  $('prevLine').onclick = () => browse(-1)
  $('nextLine').onclick = () => browse(1)
  $('lineFrom').onclick = () => close(shipment(view.line, view.clock).from)
  $('lineTo').onclick = () => close(shipment(view.line, view.clock).to)
  $('replayRoad').onclick = () => view.replay('road')
  $('replayWorks').onclick = () => view.replay('works')
  $('replayTrack').onclick = () => view.replay('track')
  $('replayRail').onclick = () => view.replay('rail')
  $('resumeLine').onclick = () => view.resume()
  $('lineBack').onclick = () => close()
  function key(code) {
    if (['Escape', 'KeyT', 'KeyN'].includes(code)) return close()
    if (code === 'ArrowLeft') browse(-1)
    if (code === 'ArrowRight') browse(1)
    if (code === 'KeyF') mode('follow')
    if (code === 'KeyC') mode('walk')
    if (code === 'KeyO') mode('overview')
    if (code === 'KeyV') mode('cab')
    if (code === 'KeyL') view.resume()
    keys.add(code)
  }
  function update(dt) {
    if (!active) return
    if (view.exit) {
      const id = view.exit,
        l = view.line,
        other = city(l.a === id ? l.b : l.a)
      close(id)
      arrive(city(id).x - other.x, city(id).z - other.z)
      return
    }
    view.tick(dt, keys)
    clock += dt
    if (clock > 0.16) {
      refresh()
      clock = 0
    }
  }
  function paint(g, axis, tiles) {
    const drawn = new Set()
    for (const tile of tiles)
      for (const id of tile.trade?.links || []) {
        if (drawn.has(id)) continue
        drawn.add(id)
        const line = exchange.lines[id - 1],
          a = city(line.a),
          b = city(line.b),
          leg = shipment(line, net.age)
        const [x, y] = axis(a.x, a.z),
          [u, v] = axis(b.x, b.z)
        g.strokeStyle = leg.train ? '#ffb341' : line.bridge ? '#86befc' : '#88d7c5'
        g.lineWidth = leg.train ? 4 : 2.6
        if (net.age < line.open) g.setLineDash([3, 5])
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(u, v)
        g.stroke()
        g.setLineDash([])
        if (!leg.idle && net.age >= line.open) {
          const f = leg.fraction
          g.fillStyle = '#fffbde'
          g.fillRect(x + (u - x) * f - 3, y + (v - y) * f - 3, 6, 6)
        }
      }
  }
  function hit(x, z) {
    const horizontal = Math.abs(x - Math.round(x)) > 0.21,
      vertical = Math.abs(z - Math.round(z)) > 0.21
    if (horizontal === vertical) return
    const a = net.tiles.get(
      Math.floor(horizontal ? x : Math.round(x)) + ',' + Math.floor(vertical ? z : Math.round(z)),
    )
    const b = net.tiles.get(
      Math.ceil(horizontal ? x : Math.round(x)) + ',' + Math.ceil(vertical ? z : Math.round(z)),
    )
    if (a && b) return exchange.links.get(linkKey(a.id, b.id))
  }
  function cross(a, b) {
    const line = exchange.links.get(linkKey(a, b))
    if (!line || line.open > net.age) return false
    open(a, line.id)
    view.setMode('walk', line.a === a ? -1 : 1)
    return true
  }
  return {
    open,
    close,
    browse,
    key,
    refresh,
    update,
    paint,
    hit,
    cross,
    get active() {
      return active
    },
    get view() {
      return view
    },
    snapshot: () =>
      active
        ? {
            id: view.line.id,
            mode: view.mode,
            live: view.live,
            clock: view.clock,
            leg: shipment(view.line, view.clock),
          }
        : null,
  }
}
