export function baseline(s, at) {
  return {
    at,
    now: s.fleet.now,
    stats: s.fleet.stats,
    units: s.fleet.units.map(({ id, counts, power, health, p, dist, task }) => ({
      id,
      counts,
      power,
      health,
      p,
      dist,
      task,
    })),
    loose: s.fleet.salvage.length,
    frontier: s.fleet.frontier || null,
    growth: s.fleet.growth ? structuredClone(s.fleet.growth) : { done: 0, milestones: [] },
  }
}
