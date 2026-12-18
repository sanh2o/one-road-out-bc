// BC Community Single-Exit Evacuation Queue & Redundancy Model

export const DEFAULTS = {
  persons_per_vehicle: 2.1,
  lane_capacity_vph: 1100,
  smoke_derate_pct: 25,
  season_factor: 1.0, // 1.0 = peak summer visitor surge, 0.0 = off-season residents only
  contraflow: 0,      // 0 = single outbound lane, 1 = contraflow reversal (+65% throughput)
  evac_speed_kmh: 55,
  detour_speed_kmh: 75,
};

export const PARAMS = {
  persons_per_vehicle: [2.1, 1.4, 3.2, 0.1, 'pax/veh', 'Persons per vehicle', 'input', 'Average evacuees per passenger car / RV'],
  lane_capacity_vph: [1100, 600, 1600, 50, 'vph', 'Mountain lane capacity', 'physics', 'Baseline 2-lane undivided highway single-direction throughput'],
  smoke_derate_pct: [25, 0, 60, 5, '%', 'Wildfire smoke derate', 'physics', 'Headway widening & speed drop in dense canyon smoke'],
  season_factor: [1.0, 0, 1.0, 0.1, 'share', 'Summer visitor surge', 'input', '0 = residents only, 1 = August peak visitor population'],
  contraflow: [0, 0, 1, 1, 'mode', 'Contraflow reversal', 'input', '0 = normal 1 outbound lane, 1 = reversible contraflow (1.65× capacity)'],
  evac_speed_kmh: [55, 25, 85, 5, 'km/h', 'Evacuation travel speed', 'physics', 'Convoy speed along primary exit corridor'],
  detour_speed_kmh: [75, 45, 95, 5, 'km/h', 'Alternate highway speed', 'physics', 'Diverted speed along paved alternate corridor'],
};

export function defaults() {
  return { ...DEFAULTS };
}

export function evaluateCommunity(comm, params = {}) {
  const p = { ...DEFAULTS, ...params };
  const mult = 1 + (comm.summer_mult - 1) * p.season_factor;
  const effectivePop = comm.pop_2021 * mult;
  const vehicles = effectivePop / p.persons_per_vehicle;

  const contraflowMult = Math.round(p.contraflow) === 1 ? 1.65 : 1.0;
  const smokeFactor = 1 - p.smoke_derate_pct / 100;
  const effectiveVph = Math.max(150, p.lane_capacity_vph * smokeFactor * contraflowMult);
  const queueClearanceHrs = vehicles / effectiveVph;

  const travelHrs = comm.primary_km / p.evac_speed_kmh;
  const isolated = comm.paved_exits <= 1;

  const hasAlt = comm.alt_km != null && comm.alt_km > 0;
  const detourExtraKm = hasAlt ? Math.max(0, comm.alt_km - comm.primary_km) : null;
  const detourMultiplier = hasAlt ? comm.alt_km / comm.primary_km : null;
  const detourExtraHrs = hasAlt ? (comm.alt_km / p.detour_speed_kmh - comm.primary_km / p.detour_speed_kmh) : null;

  // 0-100 evacuation vulnerability index: isolated exit (+45), queue time (+0..25), exposure/closures (+0..30)
  const isolationPts = isolated ? 45 : comm.paved_exits === 2 ? 18 : 6;
  const queuePts = Math.min(25, (queueClearanceHrs / 24) * 25);
  const hazardPts = Math.min(30, comm.hazard_exposure_km * 0.14 + comm.hist_closure_days * 0.65);
  const vulnerabilityScore = Math.min(100, Math.round(isolationPts + queuePts + hazardPts));

  return {
    id: comm.id,
    name: comm.name,
    effectivePop,
    vehicles,
    effectiveVph,
    queueClearanceHrs,
    travelHrs,
    isolated,
    detourExtraKm,
    detourMultiplier,
    detourExtraHrs,
    vulnerabilityScore,
    tier: isolated ? 'single-exit' : detourMultiplier != null && detourMultiplier >= 2.2 ? 'long-detour' : 'multi-exit',
  };
}

export function evaluateAll(communities, params = {}) {
  const rows = communities.map((c) => ({ c, r: evaluateCommunity(c, params) }));
  rows.sort((a, b) => b.r.vulnerabilityScore - a.r.vulnerabilityScore || b.r.queueClearanceHrs - a.r.queueClearanceHrs);
  const isolatedRows = rows.filter((x) => x.r.isolated);
  const mults = rows.map((x) => x.r.detourMultiplier).filter((m) => m != null).sort((a, b) => a - b);
  const medianMult = mults.length ? mults[Math.floor(mults.length / 2)] : 0;
  return {
    rows,
    isolatedCount: isolatedRows.length,
    isolatedPop: isolatedRows.reduce((a, b) => a + b.r.effectivePop, 0),
    medianDetourMult: medianMult,
    maxClearanceHrs: Math.max(...rows.map((x) => x.r.queueClearanceHrs)),
  };
}
