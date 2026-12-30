import { rescueState, jobs } from './rescue.js'
export function dispatch(world, view, $, keys, focus, checkpoint, fx) {
  const desk = $('responsePanel'),
    button = $('sos'),
    network = world.rescues
  let selected,
    elapsed = 0,
    task = '',
    released = true
  function reset() {
    selected = null
    elapsed = 0
    delete desk.dataset.html
    desk.hidden = true
    view.setAid(false)
  }
  function open(m, walk = false) {
    if (!m) return
    focus(m, walk)
    selected = m
    elapsed = 0
    released = !keys.has('KeyE')
    view.incidentCamera(walk)
    desk.hidden = false
  }
  function next(id) {
    const calls = [...network.current.values()]
    const i = calls.findIndex((m) => m.city === id)
    const m = calls[(i + 1) % calls.length]
    if (m) open(m)
  }
  button.onclick = () => {
    if (selected) next(selected.city)
    else open(network.current.get(view.districtId) || network.current.values().next().value)
  }
  desk.onclick = (e) => {
    const cmd = e.target.dataset.cmd
    if (cmd === 'dismiss') reset()
    if (cmd === 'join') open(selected, true)
    if (cmd === 'watch') open(selected)
    if (cmd === 'next') next(selected.city)
  }
  function tick(dt, city) {
    const count = network.current.size
    button.hidden = !count
    const text = 'SOS · ' + count + (count === 1 ? ' rescue call' : ' rescue calls') + ' ↗'
    if (button.textContent !== text) button.textContent = text
    if (!selected) return
    if (selected.city !== city?.id) {
      reset()
      return
    }
    const m = selected,
      s = rescueState(m, world.age)
    if (m !== city.rescue) {
      view.setAid(false)
      desk.innerHTML =
        '<strong>Unit ' +
        m.victim +
        ' back online</strong><br>' +
        m.part +
        ' replaced · ' +
        m.aid.length +
        ' steps by Unit 07<br><button data-cmd="dismiss">Close</button>'
      selected = null
      return
    }
    const [x, y, z] = view.position
    const distance = Math.hypot(x - s.point, z - s.pointZ)
    const available = s.active && distance <= 2.8 && y <= 0.25 && view.walking
    if (!keys.has('KeyE')) released = true
    const active = available && released && keys.has('KeyE')
    if (task !== s.phase) {
      elapsed = 0
      task = s.phase
    }
    elapsed = active ? elapsed + dt : 0
    view.setAid(active)
    const duration = [1.6, 2.4, 1.8][s.job] || 1
    if (elapsed >= duration) {
      if (network.assist(city, s.job, { x, y, z })) {
        fx.latch()
        checkpoint()
      }
      elapsed = 0
      released = false
      view.setAid(false)
    }
    const hint = !view.walking
      ? 'Join on foot to assist'
      : !s.active
        ? m.aid.includes(s.job)
          ? 'Intervention complete'
          : s.phase
        : y > 0.25
          ? 'Land before servicing'
          : distance > 2.8
            ? 'Approach casualty · ' +
              distance.toFixed(1) +
              ' m · ' +
              (s.point < x ? 'west' : 'east') +
              (Math.abs(z) > 0.7 ? (z > 0 ? ' / north' : ' / south') : '')
            : !released
              ? 'Release E'
              : 'Hold E · ' + jobs[s.job]
    const snag = view.snags[0]
    const html =
      '<b>SOS / UNIT ' +
      m.victim +
      '</b> · ' +
      (m.water ? 'Flood rescue' : 'Wind impact') +
      '<br>' +
      m.part +
      (s.broken ? ' offline' : ' restored') +
      ' · ' +
      s.remaining +
      's remaining<br>Winch ' +
      m.crew[0] +
      ' · Technician ' +
      m.crew[1] +
      '<br>' +
      s.phase +
      (s.control
        ? ' · Hands ' + Math.round(s.control.hands) + ' N · Feet ' + Math.round(s.control.feet) + ' N'
        : '') +
      (s.guided
        ? ' · Unit 07 holding'
        : s.unpicking
          ? ' · Clearing crossing'
          : s.knotted
            ? ' · Knot under load'
            : s.hits.length
              ? ' · Line caught · Unit ' + s.hits[0].id
              : '') +
      (s.bends && !s.control ? ' · Line contact ×' + s.bends : '') +
      (s.load > 0 && s.raised === 0 ? ' · ' + Math.round(s.load) + ' N' : '') +
      ' · ' +
      m.aid.length +
      '/3 assists<br><strong>' +
      (snag ? `Unit ${snag.id} · ${snag.role} · Hands ${snag.hands} N` : hint) +
      '</strong>' +
      (view.walking && s.rope.length ? '<br>Hold V near line · Scroll to lift / lower' : '') +
      '<progress value="' +
      Math.floor((100 * elapsed) / duration) +
      '" max="100"></progress><button data-cmd="' +
      (view.walking ? 'watch' : 'join') +
      '">' +
      (view.walking ? 'Watch team' : 'Join rescue') +
      '</button>' +
      (count > 1 ? '<button data-cmd="next">Next SOS</button>' : '') +
      '<button data-cmd="dismiss">Close</button>'
    if (desk.dataset.html !== html) {
      desk.dataset.html = html
      desk.innerHTML = html
    }
  }
  return {
    open,
    reset,
    tick,
    get selected() {
      return selected
    },
  }
}
