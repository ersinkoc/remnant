import { dispatch } from './dispatch.js'
import { localWeather, defenses } from './weather.js'
import { instruments } from './mobility.js'
import { fieldState } from './field.js'
import { evolutionPanel } from './evolution-panel.js'
import { frameName, designText, onFloor } from './anatomy.js'
import { categories, production, slots, model, spec } from './industry.js'
import { profileText, intention } from './careers.js'
import { shipment } from './trade.js'
import { freight } from './freight.js'
import { cityView } from './city.js'
import { biomes, tileKey, structures } from './frontier.js'

export function atlas(scene, canvas, controls, fleet, fx, clearInput, checkpoint) {
  const world = fleet.frontier
  const network = world.evolution.field
  const $ = (id) => document.getElementById(id)
  const view = cityView(scene, world, fx),
    ui = $('atlas'),
    chart = $('worldMap'),
    g = chart.getContext('2d')
  const keys = new Set()
  let active = false,
    selected = 0,
    mode = 'orbit',
    last = 0,
    drag = null,
    range = 32,
    cx = 0,
    cz = 0,
    previousControls = true,
    focusLatest = false
  const shipping = freight(scene, world, fx, select, keys, (dx, dz) => {
    setMode('walk')
    view.arrive({ dx, dz, yaw: Math.atan2(-dx, -dz) })
    refresh()
  })
  function freightMode(id) {
    if (world.rescues.player) return
    if (!active) show()
    if (view.rope.active) view.rope.toggle(false)
    shipping.open(selected, id || current()?.workers.find((w) => w.id === view.targetId)?.route)
  }
  $('openFreight').onclick = () => freightMode()
  $('cityFreight').onclick = () => freightMode()
  let old = -1,
    previousCount = -1
  const number = (n) => n.toLocaleString('en-US')
  function current() {
    return world.cities[selected - 1]
  }
  function setMode(next) {
    if (view.rope.active) view.rope.toggle(false)
    view.releaseLine()
    view.cord.toggle(false)
    if (!current()) return
    mode = next
    $('rigPanel').hidden = true
    if (next === 'field') view.mode(-1)
    else if (next === 'walk') view.mode(0)
    else if (next === 'orbit') view.mode(null)
    else if (next === 'follow' && current().workers.length) {
      const ids = current()
        .workers.filter((u) => !u.route || shipment(world.exchange.lines[u.route - 1], world.age).idle)
        .map((u) => u.id)
      if (!ids.length) {
        freightMode(current().workers[0].route)
        return
      }
      view.mode(ids[(ids.indexOf(view.targetId) + 1) % ids.length])
    }
    $('street').classList.toggle('active', mode === 'walk')
    $('overview').classList.toggle('active', mode === 'orbit')
    $('followUnit').classList.toggle('active', mode === 'follow')
    last = 0
  }
  function select(id) {
    response.reset()
    $('rigPanel').hidden = true
    const count = world.cities.length
    if (!count) {
      selected = 0
      return
    }
    selected = ((id - 1 + count) % count) + 1
    const c = current()
    view.enter(c)
    cx = c.x
    cz = c.z
    old = -1
    setMode('orbit')
  }
  let handsHome = null
  function groundHands(bot, returnToField) {
    previousControls = controls.enabled
    controls.enabled = false
    clearInput()
    document.exitPointerLock?.()
    ui.hidden = false
    active = true
    document.body.classList.add('survey')
    handsHome = returnToField
    view.cord.moveTo(scene, bot)
    view.cord.toggle(true)
  }
  function show(id) {
    if (!active) {
      previousControls = controls.enabled
      controls.enabled = false
      fleet.leave()
      clearInput()
      document.exitPointerLock?.()
      ui.hidden = false
      active = true
      document.body.classList.add('survey')
    }
    focusLatest = false
    select(id || selected || world.cities.find((c) => c.phase === 'City')?.id || 1)
    refresh()
  }
  function hide() {
    if (view.rope.active) view.rope.toggle(false)
    view.releaseLine()
    view.cord.toggle(false)
    if (handsHome) {
      const onClose = handsHome
      handsHome = null
      view.cord.moveTo()
      queueMicrotask(onClose)
    }
    if (world.rescues.player) return
    if (shipping.active) shipping.close()
    active = false
    ui.hidden = true
    controls.enabled = previousControls
    keys.clear()
    drag = null
    document.body.classList.remove('survey')
    ui.classList.remove('expanded')
  }
  let lastRows = ''
  let lastIndustry = ''
  function laboratory(c, accounts) {
    const panel = $('labPanel')
    if (panel.hidden) return
    if (!c?.lab) {
      panel.textContent = 'Awaiting assembly works'
      lastIndustry = ''
      return
    }
    const html =
      '<header>Assembly works · ' +
      number(accounts.staff.reduce((n, p) => n + p.arms + p.battery + p.drive, 0)) +
      ' parts fitted by local crews</header>' +
      slots
        .map((slot) => {
          const r = production(c.lab, slot, world.age)
          const part = model(c.lab, slot, r.tier)
          return (
            '<article><strong>' +
            categories[slot] +
            ' <b>MK ' +
            r.tier +
            '</b></strong><div>' +
            part.name +
            ' · ' +
            spec(slot, r.tier) +
            '</div><progress max="1" value="' +
            r.progress.toFixed(3) +
            '"></progress><span>' +
            (r.building ? 'Assembling' : 'Researching') +
            ' ' +
            r.next.name +
            ' · ' +
            r.seconds +
            's</span></article>'
          )
        })
        .join('')
    if (html !== lastIndustry) {
      panel.innerHTML = html
      lastIndustry = html
    }
  }
  const response = dispatch(
    world,
    view,
    $,
    keys,
    (m, walk) => {
      focusLatest = false
      closeWeather()
      for (const [panel, tab] of [
        ['roster', 'showRoster'],
        ['labPanel', 'showLab'],
        ['lineage', 'showEvolution'],
      ])
        if (!$(panel).hidden) $(tab).click()
      if (selected !== m.city) select(m.city)
      if (walk) setMode('walk')
      else {
        setMode('follow')
        view.mode(m.victim)
      }
      ui.classList.remove('expanded')
      last = 0
    },
    checkpoint,
    fx,
  )
  for (const name of [
    'showLab',
    'showRoster',
    'showEvolution',
    'watchField',
    'weatherTab',
    'overview',
    'followUnit',
  ])
    $(name).addEventListener('click', response.reset)
  function closeWeather() {
    $('weatherPanel').hidden = true
    $('weatherTab').setAttribute('aria-expanded', 'false')
  }
  for (const name of ['myRig', 'watchField', 'showLab', 'showRoster', 'showEvolution'])
    $(name).addEventListener('click', closeWeather)
  $('weatherTab').onclick = () => {
    if (!$('weatherPanel').hidden) {
      closeWeather()
      refresh()
      return
    }
    if (!$('labPanel').hidden) $('showLab').click()
    if (!$('lineage').hidden) $('showEvolution').click()
    if (!$('roster').hidden) $('showRoster').click()
    if (mode === 'field') setMode('orbit')
    $('rigPanel').hidden = true
    $('weatherPanel').hidden = false
    $('weatherTab').setAttribute('aria-expanded', 'true')
    refresh()
  }
  $('weatherPanel').onclick = (e) => {
    const button = e.target.closest('[data-weather]')
    if (!button) return
    const type = button.dataset.weather
    if (type === 'site') {
      setMode('orbit')
      view.inspectDamage()
      return
    }
    for (let i = 0; i < world.cities.length; i++) {
      const c = world.cities[(selected + i) % world.cities.length]
      const f = localWeather(c, world.age)
      if (
        type === 'flood'
          ? f.depth > 0.12
          : type === 'damage'
            ? c.weather.damage
            : f.status === 'Storm' || f.alert
      ) {
        focusLatest = false
        select(c.id)
        refresh()
        return
      }
    }
  }
  function conditions(c) {
    $('weatherTab').hidden = !c
    if (!c) return
    const w = c.weather,
      f = localWeather(c, world.age)
    const panel = $('weatherPanel')
    $('weatherTab').dataset.alert = String(f.alert || f.repair || f.depth > 0.12)
    $('weatherTab').textContent =
      'Weather · ' +
      f.status +
      ' · ' +
      f.wind.toFixed(1) +
      ' m/s' +
      (f.depth > 0.055 ? ' · ' + Math.round(f.depth * 100) + ' cm' : '') +
      (panel.hidden ? ' ↓' : ' ↑')
    if (panel.hidden) return
    const stats = world.weather.totals
    let storm = 0,
      flood = 0,
      damage = 0
    for (const place of world.cities) {
      const state = localWeather(place, world.age)
      if (state.alert || state.status === 'Storm') storm++
      if (state.depth > 0.12) flood++
      if (place.weather.damage) damage++
    }
    const nav = (key, label, count) =>
      '<button data-weather="' +
      key +
      '" ' +
      (!count ? 'disabled' : '') +
      '>' +
      label +
      ' ' +
      count +
      (count ? ' ↗' : '') +
      '</button>'
    const html =
      '<b>Weather network</b> · ' +
      world.cities.length +
      ' regions<br>' +
      nav('storm', 'Storm', storm) +
      ' ' +
      nav('flood', 'Flood', flood) +
      ' ' +
      nav('damage', 'Repair', damage) +
      '<article><strong>' +
      f.status +
      '</strong> · ' +
      f.rain.toFixed(1) +
      ' mm/h · ' +
      Math.round(f.depth * 100) +
      ' cm water<br>' +
      (w.watch > world.age
        ? 'Next front in '
        : f.repair && w.repair > world.age
          ? 'Recovery in '
          : 'Front clears in ') +
      Math.ceil(f.repair ? w.repair - world.age : f.next) +
      ' s · Reserve ' +
      w.reserve +
      ' kWh<br>' +
      (w.damage
        ? '<strong>' +
          structures[c.buildings[w.target]] +
          ' #' +
          (w.target + 1) +
          ' · ' +
          w.damage +
          '% damaged</strong><br>Unit ' +
          w.unit +
          ' restoring service · ' +
          w.loss +
          ' kWh lost'
        : f.alert && w.ready
          ? 'Unit ' + w.unit + ' securing facilities'
          : 'Facilities operational') +
      (w.damage ? '<br><button data-weather="site">Inspect worksite ↗</button>' : '') +
      '</article><article><b>Local defenses</b> · ' +
      w.avoided +
      ' losses avoided<br>' +
      w.plans
        .map(
          (p, i) =>
            defenses[i] +
            ' · ' +
            (p ? 'D-' + p.id + ' · Gen ' + p.generation + ' · ' + p.count + ' sections' : 'No design yet'),
        )
        .join('<br>') +
      '</article><article class="weatherLog">' +
      w.history.map((row) => 'Unit ' + row.unit + ' · ' + row.message).join('<br>') +
      '</article>' +
      number(stats.repaired) +
      ' repairs · ' +
      number(stats.designs) +
      ' designs worldwide'
    if (panel.dataset.rendered !== html) {
      panel.innerHTML = html
      panel.dataset.rendered = html
    }
  }
  const showParts = evolutionPanel(world, $, refresh)
  for (const name of ['showLab', 'showRoster', 'showEvolution'])
    $(name).addEventListener('click', () => {
      $('rigPanel').hidden = true
    })
  $('showLab').onclick = () => {
    if (!$('lineage').hidden) $('showEvolution').click()
    if (!$('roster').hidden) $('showRoster').click()
    const panel = $('labPanel')
    panel.hidden = !panel.hidden
    $('showLab').setAttribute('aria-expanded', !panel.hidden)
    $('showLab').textContent = panel.hidden ? 'Research ↓' : 'Close research ↑'
    refresh()
  }
  function roster(c, accounts) {
    $('showRoster').hidden = !accounts?.staff.length
    if (!accounts?.staff.length) {
      $('roster').hidden = true
      $('showRoster').setAttribute('aria-expanded', 'false')
      $('showRoster').textContent = 'Robot roster ↓'
      return
    }
    if ($('roster').hidden) return
    $('payroll').textContent =
      number(accounts.wages) + ' cr in wages · ' + number(accounts.sales) + ' cr in parts'
    const html = accounts.staff
      .map((p) => {
        const equipment = view.staff.find((u) => u.w.id === p.id)?.bot.transport
        const worker = c.workers.find((a) => a.id === p.id)
        const job =
          worker?.response != null
            ? view.staff.find((u) => u.w.id === p.id)?.role || 'Storm patrol'
            : p.line
              ? 'Line ' + p.line
              : 'Local distribution'
        return (
          '<button data-robot="' +
          p.id +
          '" data-route="' +
          (p.line || 0) +
          '"><strong>' +
          p.id +
          ' · ' +
          frameName(onFloor(p, world.age)) +
          ' · ' +
          p.role +
          ' <b>' +
          p.wallet +
          ' cr</b></strong><span>' +
          job +
          (equipment ? ' · F-' + equipment.id + ' ' + equipment.type : '') +
          ' · ' +
          p.jobs +
          (p.jobs === 1 ? ' delivery · ' : ' deliveries · ') +
          p.spent +
          ' cr spent</span><span>' +
          (world.age < p.readyAt
            ? 'Fabricating ' + p.layout.code
            : designText(p) + (p.layout ? ' · ' + p.layout.reason : '')) +
          '</span><span>Lift MK ' +
          p.arms +
          ' · ' +
          p.wh +
          ' Wh · Drive ' +
          p.drive +
          '</span><small>' +
          (worker?.failures || worker?.rescues
            ? (worker.failures || 0) + ' breakdowns · ' + (worker.rescues || 0) + ' rescues<br>'
            : '') +
          (p.last ? 'Last fit · ' + p.last + '<br>' : '') +
          (p.invention
            ? (p.testing ? 'Testing ' : 'Fitted ') +
              'E-' +
              p.invention.id +
              ' · ' +
              (100 * p.gain).toFixed(1) +
              '% effort saved vs stock<br>'
            : '') +
          intention(p) +
          '</small></button>'
        )
      })
      .join('')
    if (lastRows !== html) {
      $('rosterRows').innerHTML = html
      lastRows = html
    }
  }
  $('showRoster').onclick = () => {
    if (!$('lineage').hidden) $('showEvolution').click()
    if (!$('labPanel').hidden) $('showLab').click()
    const panel = $('roster')
    panel.hidden = !panel.hidden
    $('showRoster').setAttribute('aria-expanded', !panel.hidden)
    $('showRoster').textContent = panel.hidden ? 'Robot roster ↓' : 'Close roster ↑'
    refresh()
  }
  $('rosterRows').onclick = (e) => {
    const row = e.target.closest('button')
    if (!row) return
    if (+row.dataset.route) freightMode(+row.dataset.route)
    else {
      setMode('follow')
      view.mode(+row.dataset.robot)
      labelMode()
    }
  }
  function labelMode() {
    const c = current()
    if (!c) return
    const w = c.workers.find((u) => u.id === view.targetId)
    $('visitState').textContent = w
      ? 'UNIT ' +
        w.id +
        '   /   ' +
        (view.followed?.role || '') +
        '  ' +
        Math.round(view.followed?.battery || 100) +
        '%  /  ' +
        w.mined +
        ' mined   ·   ' +
        w.built +
        ' built   ·   ' +
        w.assembled +
        ' assembled'
      : view.walking
        ? 'UNIT 07  /  STREET VIEW'
        : c.job.toUpperCase() +
          '  /  ' +
          c.workers.length +
          ' workers  ·  ' +
          c.buildings.length +
          ' structures'
    if (w?.route && !shipment(world.exchange.lines[w.route - 1], world.age).idle) {
      $('visitState').textContent =
        'UNIT ' + w.id + '   /   Freight carrier on line ' + w.route + '   ·   Press T to track'
    }
    if (
      w &&
      view.followed?.profile &&
      (!w.route || shipment(world.exchange.lines[w.route - 1], world.age).idle)
    )
      $('visitState').textContent =
        'UNIT ' +
        w.id +
        ' / ' +
        view.followed.role +
        ' · ' +
        Math.round(view.followed.battery) +
        '% / ' +
        profileText(view.followed.profile)
    $('flowKey').hidden = !view.overlay
    const read = view.overlay && view.readings
    $('showFlow').classList.toggle('active', !!view.overlay)
    $('showFlow').textContent =
      'B · ' +
      (view.overlay === 1 ? 'Wind' : view.overlay === 2 ? 'Water' : 'Flow view') +
      (read ? ' · ' + read.speed.toFixed(2) + ' m/s · Curl ' + read.curl.toFixed(2) + ' /s' : '')
    $('myRig').hidden = false
    const kit = network.loadout
    $('myRig').textContent =
      Math.abs(view.position[1] - 0.039) > 0.08
        ? 'Land on dry ground to refit'
        : 'Unit 07 · Mobility  ' +
          (kit.flight ? ' F-' + kit.flight : '') +
          (kit.swim ? ' F-' + kit.swim : '') +
          ' ▾'
    if (view.walking) {
      $('visitState').textContent =
        '07 · ' +
        view.mobility.toUpperCase() +
        ' · ' +
        Math.round(kit.charge) +
        '%  /  ' +
        (kit.flight ? 'Space ↑ · Ctrl ↓ · ' : '') +
        (kit.swim ? 'Auto-swim' : 'Fit pontoons for canals') +
        (view.dynamics ? ' · ' + instruments(view.dynamics) : '')
    }
    const f = c.field
    $('watchField').hidden = !f
    $('fieldDetails').hidden = mode !== 'field' || !f
    if (f) {
      const st = fieldState(f, world.age)
      $('watchField').textContent =
        mode === 'field' ? 'End observation ↑' : 'Field trials · ' + (f.test?.action || st.phase) + ' ↗'
      if (mode === 'field') {
        const s = f.site
        $('visitState').textContent =
          'SCOUT ' +
          c.id +
          '  /  ' +
          st.phase +
          '  ·  ' +
          Math.round(st.charge) +
          '%  ·  ' +
          (st.load ? s.payload : 0) +
          ' kg'
        const details =
          [
            '<b>Unit ' + f.author + ' / Scout ' + c.id + '</b>',
            s.width.toFixed(1) +
              ' m · ' +
              (s.depth
                ? s.depth.toFixed(1) + ' m deep · ' + s.current.toFixed(1) + ' m/s current'
                : 'Loose ground') +
              (s.ridge ? ' · ' + s.ridge.toFixed(1) + ' m ledge' : ''),
            f.block ? 'Obstacle · ' + f.block : 'Survey in progress',
            f.rig ? 'Build ' + f.attempt + ' · ' + f.test.action : 'Scanning route',
            f.rig
              ? [
                  f.rig.litres ? Math.round(f.rig.litres) + ' L displacement' : '',
                  f.rig.jet ? Math.round(f.rig.jet) + ' N jet' : '',
                  f.rig.lift ? Math.round(f.rig.lift) + ' N lift' : '',
                  'Grip ' + f.rig.grip.toFixed(2),
                ]
                  .filter(Boolean)
                  .join(' · ')
              : '',
            f.rig
              ? s.reach.toFixed(2) + ' m retrieval · ' + f.rig.tool.sleeves.length + ' telescoping stages'
              : '',
            f.published
              ? 'F-' +
                f.id +
                (f.parent ? ' from F-' + f.parent : ' · Original') +
                ' · Samples returned ' +
                (1 + Math.floor((world.age - f.published) / 36))
              : 'Pending field validation',
            '<strong>' +
              st.phase +
              ' · ' +
              (f.test ? f.test.energy.toFixed(1) + ' Wh / trip' : 'No route yet') +
              '</strong>',
          ]
            .filter(Boolean)
            .join('<br>') +
          '<div class="fieldLinks">' +
          ['swimming', 'flight', 'crawl']
            .map(
              (k) =>
                '<button ' +
                (world.evolution.field.actions.has(k) ? '' : 'disabled title="Awaiting discovery"') +
                ' data-track="' +
                k +
                '">' +
                k +
                ' ↗</button>',
            )
            .join('') +
          '</div>'
        if ($('fieldDetails').dataset.last !== details) {
          $('fieldDetails').innerHTML = details
          $('fieldDetails').dataset.last = details
        }
      }
    }
    $('followUnit').disabled = !c.workers.length
  }
  function paint() {
    const w = chart.width,
      h = chart.height
    const axis = (x, z) => [w / 2 + (x - cx) * range, h / 2 + (z - cz) * range]
    g.fillStyle = '#0c191e'
    g.fillRect(0, 0, w, h)
    const tiles = []
    for (let z = Math.floor(cz - h / (2 * range)) - 1; z <= Math.ceil(cz + h / (2 * range)) + 1; z++) {
      for (let x = Math.floor(cx - w / (2 * range)) - 1; x <= Math.ceil(cx + w / (2 * range)) + 1; x++) {
        const key = tileKey(x, z),
          site = world.tiles.get(key),
          edge = world.edges.get(key)
        const [a, b] = axis(x, z)
        g.fillStyle = site
          ? site.id === 0
            ? '#946c2c'
            : ('0' + biomes[site.type][1].toString(16)).slice(-6).replace(/^/, '#') + '65'
          : edge
            ? '#1b3037'
            : '#112229'
        g.fillRect(a - range * 0.47, b - range * 0.47, range * 0.94, range * 0.94)
        if (site) tiles.push(site)
        else if (edge && range > 20) {
          g.fillStyle = '#4b696b'
          g.fillRect(a - 1.6, b - 1.6, 3.2, 3.2)
        }
      }
    }
    function line(c) {
      const root = world.cities[c.source - 1] || { x: 0, z: 0 }
      g.beginPath()
      g.moveTo(...axis(root.x, root.z))
      g.lineTo(...axis(c.x, c.z))
      g.stroke()
    }
    g.lineWidth = 1.6
    g.strokeStyle = '#89b2a390'
    for (const c of tiles) if (c.id) line(c)
    shipping.paint(g, axis, tiles)
    if (world.convoy) {
      const t = world.convoy,
        r = world.cities[t.source - 1] || { x: 0, z: 0 }
      const f = (world.age - t.start) / (t.arrival - t.start)
      g.strokeStyle = '#ffcb6e'
      g.setLineDash([4, 3])
      line(t)
      g.setLineDash([])
      g.beginPath()
      g.arc(...axis(r.x + (t.x - r.x) * f, r.z + (t.z - r.z) * f), 4, 0, Math.PI * 2)
      g.fillStyle = '#fff4c4'
      g.fill()
    }
    for (const c of tiles) {
      const [a, b] = axis(c.x, c.z)
      const f = c.id ? localWeather(c, world.age) : null
      g.fillStyle = !c.id
        ? '#ffd172'
        : f.depth > 0.12
          ? '#4fb8ff'
          : c.weather.damage
            ? '#ff785f'
            : f.alert || f.status === 'Storm'
              ? '#ffbd55'
              : c.phase === 'City'
                ? '#9df4dd'
                : '#e7e5c4'
      const size = Math.min(range * 0.21, c.phase === 'City' ? 8 : 4.7)
      if (!c.id) g.fillRect(a - 6, b - 6, 12, 12)
      else {
        g.beginPath()
        g.arc(a, b, size, 0, Math.PI * 2)
        g.fill()
      }
      if (world.rescues.current.has(c.id)) {
        g.strokeStyle = '#ffae69'
        g.lineWidth = 2
        g.beginPath()
        g.arc(a, b, size + 4, 0, Math.PI * 2)
        g.stroke()
      }
      if (c.id === selected) {
        g.strokeStyle = '#ffbc4c'
        g.lineWidth = 2
        g.strokeRect(a - range * 0.46, b - range * 0.46, range * 0.92, range * 0.92)
      }
      if (range > 55) {
        g.fillStyle = '#fff'
        g.textAlign = 'center'
        g.font = '13px monospace'
        g.fillText(c.id ? String(c.id) : 'HOME', a, b + 22)
      }
    }
    g.fillStyle = '#a1b2b5'
    g.textAlign = 'right'
    g.font = 'bold 14px monospace'
    g.fillText('N ↑', w - 12, 22)
  }
  function refresh() {
    const t = world.totals
    $('census').textContent =
      number(fleet.residents + t.robots) + ' robots  ·  ' + number(t.cities) + ' cities'
    const links = world.exchange.lines.length
    $('tradeCount').textContent = links ? links + ' lines' : 'Awaiting trade'
    $('cityFreight').title = 'Click a road on the map or press T for a live contract'
    $('atlasPop').textContent = number(fleet.residents + t.robots)
    $('atlasCities').textContent = number(t.cities)
    $('atlasSites').textContent = number(t.regions)
    if (active) {
      $('latest').classList.toggle('active', focusLatest)
      if (
        !shipping.active &&
        (!selected || focusLatest) &&
        world.cities.length &&
        selected !== world.cities.length
      )
        select(world.cities.length)
      const c = current()
      conditions(c)
      $('regionName').textContent = c?.name || 'Northern pass'
      $('districtType').textContent = c ? biomes[c.type][0] + '   /   ' + c.phase : 'EXPEDITION CONTROL'
      $('visitState').textContent = world.launched
        ? 'Survey rover in transit'
        : 'Waiting for the first survey kit'
      $('reserves').textContent = c
        ? number(c.remaining[0]) +
          ' ore · ' +
          number(c.remaining[1]) +
          ' silicon · ' +
          number(c.stock[2]) +
          ' kWh'
        : 'Home crew is preparing the route'
      $('surveyNews').textContent = world.convoy
        ? 'Surveying  ' +
          world.convoy.x +
          ' / ' +
          world.convoy.z +
          '   ·   ' +
          Math.ceil(world.convoy.arrival - world.age) +
          's'
        : world.events[0]?.text || 'Awaiting survey crew'
      if (old !== selected || previousCount !== t.regions) {
        $('index').value = selected || ''
        $('index').max = t.regions
        old = selected
        previousCount = t.regions
      }
      const trade = c ? world.exchange.balance(c) : null
      const accounts = c ? world.exchange.payroll(c) : null
      roster(c, accounts)
      laboratory(c, accounts)
      showParts(accounts)
      $('market').textContent = c?.trade?.links.length
        ? c.trade.links.length +
          ' freight links · ' +
          number(trade.received.reduce((a, b) => a + b, 0)) +
          ' received · ' +
          number(trade.credits + accounts.net) +
          ' cr after payroll'
        : ''
      $('regionCount').textContent = '/ ' + number(t.regions)
      labelMode()
      paint()
    }
  }
  function toggleMap() {
    ui.classList.toggle('expanded')
    paint()
  }
  $('mapToggle').onclick = toggleMap
  $('openAtlas').onclick = () => show()
  $('returnBay').onclick = hide
  function browse(d) {
    focusLatest = false
    select(selected + d)
    refresh()
  }
  $('nextCity').onclick = () => browse(1)
  $('prevCity').onclick = () => browse(-1)
  $('latest').onclick = () => {
    focusLatest = !focusLatest
    $('latest').classList.toggle('active', focusLatest)
    if (focusLatest) select(world.cities.length)
    refresh()
  }
  $('index').onchange = () => {
    focusLatest = false
    select(Math.min(world.cities.length, Math.max(1, Math.trunc(+$('index').value))))
    refresh()
  }
  $('showFlow').onclick = () => {
    view.cycleFlow()
    refresh()
  }
  $('myRig').onclick = () => {
    const panel = $('rigPanel')
    if (!panel.hidden) {
      panel.hidden = true
      return
    }
    if (!$('lineage').hidden) $('showEvolution').click()
    if (!$('labPanel').hidden) $('showLab').click()
    if (!$('roster').hidden) $('showRoster').click()
    if (mode === 'field') setMode('orbit')
    if (Math.abs(view.position[1] - 0.039) > 0.08) {
      $('myRig').title = 'Land on dry ground before refitting'
      return
    }
    panel.hidden = false
    panel.innerHTML =
      '<b>Unit 07 / Published designs</b><br>Free workshop fit · dry ground only' +
      ['flight', 'swim']
        .map((type) => {
          const list = network.catalog[type]
          return (
            '<label>' +
            (type === 'flight' ? 'Lift rotors' : 'Pontoons & jets') +
            '<select id="fit' +
            type +
            '"><option value="0">' +
            (list.length ? 'None' : 'Awaiting first field trial') +
            '</option>' +
            list
              .slice()
              .reverse()
              .map(
                (f) =>
                  '<option value="' +
                  f.id +
                  '" ' +
                  (f.id === network.loadout[type] ? 'selected' : '') +
                  '>F-' +
                  f.id +
                  ' · Unit ' +
                  f.author +
                  (typeof f.id === 'string' ? ' · from F-' + f.parent : '') +
                  ' · ' +
                  (type === 'flight'
                    ? Math.round(f.rig.lift) + ' N · ' + Math.floor(f.rig.lift / 9.81) + ' kg static limit'
                    : Math.round(f.rig.litres) + ' L · ' + Math.round(f.rig.jet) + ' N jet') +
                  '</option>',
              )
              .join('') +
            '</select></label>'
          )
        })
        .join('') +
      'WASD · Space to climb · Ctrl to land<br>Walk forward from the crossroads to swim.<br><button id="mountRig">Install & walk</button>'
    $('mountRig').onclick = () => {
      if (Math.abs(view.position[1] - 0.039) > 0.08) return
      for (const type of ['flight', 'swim'])
        network.equip(
          type,
          /^E/.test($('fit' + type).value) ? $('fit' + type).value : Number($('fit' + type).value),
        )
      panel.hidden = true
      setMode('walk')
      fx.latch()
      checkpoint()
      refresh()
    }
  }
  $('fieldDetails').onclick = (e) => {
    const action = e.target.dataset.track
    if (!action) return
    let best
    for (const c of world.cities) {
      const f = c.field
      if (!f?.test?.ok || !f.test.action.toLowerCase().includes(action)) continue
      const state = fieldState(f, world.age)
      const score =
        (state.phase === f.test.action ? 1 : 0) + Math.max(0, 1 - Math.abs(state.x / f.site.width - 0.5) * 2)
      if (!best || best.score < score) best = { score, id: c.id }
    }
    if (!best) {
      e.target.textContent = 'Pending'
      return
    }
    focusLatest = false
    select(best.id)
    setMode('field')
    refresh()
  }
  $('watchField').onclick = () => {
    if (!$('lineage').hidden) $('showEvolution').click()
    if (!$('labPanel').hidden) $('showLab').click()
    if (!$('roster').hidden) $('showRoster').click()
    setMode(mode === 'field' ? 'orbit' : 'field')
    refresh()
  }
  $('overview').onclick = () => setMode('orbit')
  $('street').onclick = () => setMode('walk')
  $('followUnit').onclick = () => setMode('follow')
  function zoom(factor) {
    range = Math.max(7, Math.min(135, range * factor))
    paint()
  }
  $('closer').onclick = () => zoom(1.35)
  $('farther').onclick = () => zoom(0.75)
  chart.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(e.deltaY < 0 ? 1.18 : 0.85)
    },
    { passive: false },
  )
  const coord = (e) => {
    const rect = chart.getBoundingClientRect()
    return [
      ((e.clientX - rect.left) * chart.width) / rect.width,
      ((e.clientY - rect.top) * chart.height) / rect.height,
    ]
  }
  chart.onpointerdown = (e) => {
    chart.setPointerCapture(e.pointerId)
    const [x, y] = coord(e)
    drag = { x, y, cx, cz }
  }
  chart.onpointermove = (e) => {
    if (!drag) return
    const [x, y] = coord(e)
    cx = drag.cx - (x - drag.x) / range
    cz = drag.cz - (y - drag.y) / range
    paint()
  }
  chart.onpointerup = (e) => {
    if (!drag) return
    const [x, y] = coord(e),
      click = Math.hypot(x - drag.x, y - drag.y) < 6
    drag = null
    if (!click) return
    const route = shipping.hit(cx + (x - chart.width / 2) / range, cz + (y - chart.height / 2) / range)
    if (route) return freightMode(route.id)
    const tile = world.tiles.get(
      tileKey(
        Math.round(cx + (x - chart.width / 2) / range),
        Math.round(cz + (y - chart.height / 2) / range),
      ),
    )
    if (tile?.id === 0) return hide()
    if (tile) {
      focusLatest = false
      select(tile.id)
      ui.classList.remove('expanded')
      refresh()
    }
  }
  chart.onpointercancel = () => (drag = null)
  function stop(e) {
    e.stopImmediatePropagation()
    if (e.cancelable) e.preventDefault()
  }
  let orbit = null
  function cordMode(on) {
    if (on && view.rope.state().ends.length) return
    if (handsHome) {
      hide()
      return
    }
    if (on) {
      if (!current() || view.injury?.phase || view.mobility !== 'ground') return
      if (!view.walking) setMode('walk')
      response.reset()
      ui.classList.remove('expanded')
      focusLatest = false
    }
    orbit = null
    keys.clear()
    if (view.rope.active) view.rope.toggle(false)
    view.cord.toggle(on)
    checkpoint()
  }
  function toggleField() {
    if (!current() || view.injury?.phase) return
    if (!view.walking) setMode('walk')
    response.reset()
    view.rope.toggle(!view.rope.active)
    checkpoint()
  }
  $('openCord').onclick = toggleField
  $('closeCord').onclick = () => cordMode(false)
  $('cordAssist').onclick = () => view.cord.key('KeyH')
  $('cordAir').onclick = () => view.cord.key('KeyB')
  canvas.addEventListener('contextmenu', (e) => {
    if (view.cord.active) e.preventDefault()
  })
  for (const event of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel']) {
    canvas.addEventListener(
      event,
      (e) => {
        if (!active) return
        stop(e)
        if (view.cord.active) return view.cord.pointer(e)
        const cameraView = shipping.active ? shipping.view : view
        if (event === 'wheel') {
          if (!shipping.active && view.adjustLine(e.deltaY)) return
          cameraView.zoom(e.deltaY)
          return
        }
        if (event === 'pointerdown') {
          orbit = [e.clientX, e.clientY]
          canvas.setPointerCapture(e.pointerId)
        }
        if (event === 'pointermove' && orbit) {
          cameraView.rotate(e.clientX - orbit[0], e.clientY - orbit[1])
          orbit = [e.clientX, e.clientY]
        }
        if (event === 'pointerup' || event === 'pointercancel') orbit = null
      },
      { capture: true, passive: false },
    )
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (document.querySelector('dialog[open]')) return
      if (active && (world.rescues.player || view.injury?.trip)) {
        stop(e)
        return
      }
      if (e.target.closest?.('#rigPanel select')) {
        e.stopImmediatePropagation()
        return
      }
      if (e.target === $('index') || e.target === $('lineIndex')) {
        if (e.code === 'Enter' || e.code === 'Escape') e.target.blur()
        e.stopImmediatePropagation()
        return
      }
      if (active && view.cord.active) {
        stop(e)
        if (!e.repeat) {
          if (e.code === 'KeyY') {
            if (handsHome) {
              hide()
              return
            }
            cordMode(false)
            toggleField()
          } else if (e.code === 'Escape' || e.code === 'KeyG') cordMode(false)
          else view.cord.key(e.code)
        }
        return
      }
      if (shipping.active) {
        stop(e)
        if (!e.repeat) shipping.key(e.code)
        return
      }
      if (e.code === 'KeyT') {
        stop(e)
        if (!e.repeat) freightMode()
        return
      }
      if (e.code === 'KeyN' && !e.repeat) {
        stop(e)
        active ? hide() : show()
        return
      }
      if (!active) return
      stop(e)
      if (e.repeat) return
      if (e.code === 'KeyY') {
        toggleField()
        return
      }
      if (view.rope.active && e.code !== 'KeyG' && view.rope.key(e.code)) {
        keys.add(e.code)
        return
      }
      if (e.code === 'Escape') {
        if (!$('responsePanel').hidden) response.reset()
        else if (ui.classList.contains('expanded')) toggleMap()
        else hide()
        return
      }
      if (!view.walking && e.code === 'ArrowRight') browse(1)
      if (!view.walking && e.code === 'ArrowLeft') browse(-1)
      if (e.code === 'KeyG') {
        cordMode(true)
        return
      }
      if (e.code === 'KeyR') $('sos').click()
      if (e.code === 'KeyB') $('showFlow').click()
      if (e.code === 'KeyM') toggleMap()
      if (e.code === 'KeyF') setMode('follow')
      if (e.code === 'KeyC') setMode(view.walking ? 'orbit' : 'walk')
      keys.add(e.code)
    },
    true,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  return {
    show,
    researchReport(from, to) {
      let discoveries = 0,
        releases = 0,
        latest
      for (const c of world.cities) {
        if (!c.lab || c.lab.start > to) continue
        for (const slot of slots) {
          const previous = production(c.lab, slot, from),
            current = production(c.lab, slot, to)
          const made = current.tier - (previous?.tier ?? 2)
          releases += made
          discoveries += made + Number(current.building) - Number(previous?.building ?? false)
          if (made > 0) {
            const last = model(c.lab, slot, current.tier)
            if (!latest || last.ready > latest.ready) latest = { ...last, city: c.id, place: c.name }
          }
        }
      }
      return { discoveries, releases, latest }
    },
    showRescue(id) {
      if (world.rescues.player) return
      show(id)
      response.open(world.rescues.current.get(id) || world.rescues.current.values().next().value)
    },
    showWeather(id) {
      if (world.rescues.player) return
      show(id)
      if ($('weatherPanel').hidden) $('weatherTab').click()
    },
    showResearch(id) {
      if (world.rescues.player) return
      show(id)
      if ($('labPanel').hidden) $('showLab').click()
    },
    groundHands,
    freightMode,
    hide,
    get active() {
      return active
    },
    update(dt) {
      if (handsHome) {
        view.cord.tick(world.age, dt)
        return
      }
      last -= dt
      if (last <= 0) {
        refresh()
        last = 0.24
      }
      if (shipping.active) {
        shipping.update(dt)
        return
      }
      if (!active || !current()) return
      if (!world.rescues.player && !view.injury?.trip) response.tick(dt, current())
      view.setTether(!!response.selected)
      const route = view.tick(world.age, dt, keys)
      const hurt = view.injury,
        panel = $('casualty')
      const recovering = ui.classList.contains('disabled07')
      ui.classList.toggle('disabled07', !!hurt?.phase)
      if (hurt?.first) {
        focusLatest = false
        ui.classList.remove('expanded')
        keys.clear()
        response.reset()
        fx.latch()
        checkpoint()
      }
      if (recovering && !hurt?.phase) {
        fx.latch()
        checkpoint()
      }
      panel.hidden = !hurt
      if (hurt) {
        const support = hurt.support
          ? '<br>Hands ' +
            Math.round(hurt.support.hands) +
            ' N · Feet ' +
            Math.round(hurt.support.feet) +
            ' N'
          : ''
        const html = hurt.trip
          ? '<b>UNIT 07 / LINE SNAG</b><br>' + hurt.phase + support
          : '<b>UNIT 07 / ' +
            (hurt.water ? 'FLOOD' : 'WIND IMPACT') +
            '</b><br>' +
            (hurt.phase
              ? hurt.part +
                (hurt.broken ? ' offline' : ' restored') +
                '<br>Winch ' +
                hurt.crew[0] +
                ' · Technician ' +
                hurt.crew[1] +
                '<br>' +
                hurt.phase +
                support +
                (hurt.lineAlert ? '<br>' + hurt.lineAlert : '') +
                ' · ' +
                (hurt.bends ? 'Line contact ×' + hurt.bends + ' · ' : '') +
                hurt.tension +
                ' N · ' +
                hurt.remaining +
                's<br>Drive locked · Drag to look around'
              : (hurt.sheltered
                  ? 'No clear tow path or crew'
                  : hurt.braced
                    ? 'Braced · Keep holding Q'
                    : 'Stability warning · Hold Q to brace') +
                '<progress max="100" value="' +
                Math.round(100 * hurt.risk) +
                '"></progress>')
        if (panel.innerHTML !== html) panel.innerHTML = html
      }
      if (route) {
        if (route.tile.id === 0) {
          hide()
          return false
        }
        focusLatest = false
        if (shipping.cross(selected, route.tile.id)) return
        select(route.tile.id)
        setMode('walk')
        view.arrive(route)
        refresh()
        view.tick(world.age, 0.001, keys)
      }
    },
    draw(renderer, camera) {
      if (handsHome) {
        view.cord.draw(renderer, camera)
        return true
      }
      if (shipping.active) {
        shipping.view.draw(renderer, camera)
        return true
      }
      if (!active || !current()) return false
      view.draw(renderer, camera)
      return true
    },
    cord: view.cord.cord,
    ropeKit: () => (handsHome || !active || !current() ? view.cord.save() : undefined),
    loadRope: (data) => {
      if (data) view.cord.restore({ ...data, active: false })
    },
    save: () =>
      !handsHome && active && current()
        ? {
            selected,
            mode,
            rescue: response.selected?.start,
            view: view.save(),
            line: shipping.snapshot()?.id,
          }
        : null,
    restore(data) {
      if (!data || !world.cities[data.selected - 1]) return
      show(world.rescues.player?.city || data.selected)
      setMode(world.rescues.player ? 'walk' : data.mode)
      const call = world.rescues.current.get(data.selected)
      if (call && call.start === data.rescue) response.open(call, data.mode === 'walk')
      view.restore(data.view)
      if (data.line) freightMode(data.line)
    },
    state: () => ({
      active,
      selected,
      mode,
      unit: view.targetId,
      transports: view.staff
        .filter((u) => u.bot.root.visible && u.bot.transport)
        .map((u) => [u.w.id, u.bot.transport.type, u.bot.transport.id]),
      fieldRope: view.rope.state(),
      sled: view.sled,
      cord: view.cord.state(),
      snags: view.snags,

      injury: view.injury,
      rescue: response.selected,
      weather: current() ? localWeather(current(), world.age) : null,
      wash: view.wash,
      overlay: view.overlay,
      flow: view.readings,
      position: view.position,
      dynamics: view.dynamics,
      mobility: view.mobility,
      loadout: { ...network.loadout },
      freight: shipping.snapshot(),
      coords: current() ? [current().x, current().z] : null,
    }),
  }
}
