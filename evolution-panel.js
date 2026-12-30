import { families, geometryOf } from './evolution.js'
const pct = (n) => (100 * n).toFixed(2) + '%'
const link = (id) => '<button data-part="' + id + '">E-' + id + '</button>'
function drawing(p, parent) {
  function path(part) {
    const { outline, holes } = geometryOf(part.genes)
    return [outline, ...holes]
      .map(
        (loop) =>
          'M' +
          loop.map(([x, y]) => [10 + x * 300, 88 - y * 300].map((v) => v.toFixed(2)).join(',')).join('L') +
          'Z',
      )
      .join('')
  }
  return `<svg viewBox="0 0 320 176" role="img" aria-label="Machining profile of E-${p.id}">
  <path d="M0 88H320" stroke="#698b90" stroke-dasharray="6 4"/>
  <path d="${path(p)}" fill="#42ceb14a" stroke="#82fddb" fill-rule="evenodd"/>
  ${parent ? '<path d="' + path(parent) + '" fill="none" stroke="#ffbf6a" stroke-dasharray="4 3"/>' : ''}
  <text x="8" y="15" fill="#82fddb">E-${p.id} / ${p.genes.length} SECTIONS</text>
  <text x="8" y="168" fill="#ffbf6a">${parent ? '– – E-' + parent.id + '  PARENT' : 'ORIGINAL DESIGN'}</text></svg>`
}
export function evolutionPanel(world, $, refresh) {
  const panel = $('lineage'),
    toggle = $('showEvolution'),
    e = world.evolution
  let selected, last
  toggle.onclick = () => {
    if (!$('labPanel').hidden) $('showLab').click()
    if (!$('roster').hidden) $('showRoster').click()
    panel.hidden = !panel.hidden
    toggle.setAttribute('aria-expanded', !panel.hidden)
    toggle.textContent = panel.hidden ? 'Evolution ↓' : 'Evolution ↑'
    selected = null
    refresh()
  }
  panel.onclick = (event) => {
    const button = event.target.closest('button[data-part]')
    if (!button) return
    const id = Number(button.dataset.part)
    selected = e.archive.get(id) || [...e.recent, ...e.trials.values()].find((p) => p.id === id)
    refresh()
    panel.scrollTop = 0
  }
  return (accounts) => {
    if (panel.hidden) return
    const live = [...e.trials.values()]
    const winners = e.lines.flatMap((line) => line.slice(-3)).sort((a, b) => b.released - a.released)
    const p = selected || winners[0] || live[0] || e.recent[0]
    let html = `<div class="geneHead"><b>Design network</b><button data-part="0">${selected ? 'Latest ↗' : '● Live'}</button></div>
    ${e.archive.size} released · ${e.inherited} inherited · ${e.rejected} rejected`
    if (!p) html += '<p>Waiting for experienced units to complete their first chassis refits.</p>'
    else {
      const parent = e.archive.get(p.parent)
      const users = accounts?.staff.filter((u) => u.invention === p).map((u) => u.id) || []
      const status = !p.finished
        ? p.start > world.age
          ? 'Machining'
          : 'Field trial'
        : p.released
          ? 'Released'
          : 'Rejected'
      html += `<article><b>${families[p.slot]} · Gen ${p.generation}</b> / ${status}<br>
      Unit ${p.author} · ${world.cities[p.city - 1].name}
      ${drawing(p, parent)}
      ${parent ? 'Derived from ' + link(p.parent) + (p.mate ? ' + ' + link(p.mate) : '') + '<br>' : ''}
      ${
        p.work
          ? `Load ${+p.work.load.toFixed(2)} · ${+p.work.distance.toFixed(1)} m · Draw ${+p.work.draw.toFixed(1)}<br>
      <strong>${pct(Math.abs(p.gain))} ${p.gain >= 0 ? 'less' : 'more'} modeled effort</strong> vs best reference`
          : 'Awaiting the next completed delivery'
      }
      <br>Mass ${p.metrics.mass.toFixed(2)} · Flex ${p.metrics.flex.toFixed(2)} · Cooling ${p.metrics.heat.toFixed(2)}
      <br>Local units · ${users.join(', ') || 'None fitted'}
      </article>`
      const children = [...e.archive.values()].filter((x) => x.parent === p.id || x.mate === p.id)
      if (children.length)
        html +=
          'Descendants ' +
          children
            .slice(-5)
            .map((x) => link(x.id))
            .join(' ') +
          '<br>'
      for (const [label, list] of [
        ['In progress', live],
        ['Released', winners],
        ['Rejected', e.recent.filter((x) => !x.released).slice(0, 5)],
      ]) {
        if (list.length)
          html += '<div class="geneRow">' + label + ' ' + list.map((x) => link(x.id)).join(' ') + '</div>'
      }
    }
    if (html !== last) {
      last = html
      panel.innerHTML = html
    }
  }
}
