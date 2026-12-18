import { chrome, loadData, fmt, COL, clear, hBars, queueCurveSvg, badge, defaults, evaluateCommunity } from './common.js';
import { PARAMS } from './model.js';
chrome('calc');
const data = await loadData();
const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const state = { cId: data.byId[q.get('c')] ? q.get('c') : 'whistler', p: defaults() };
for (const k of Object.keys(PARAMS)) if (q.has(k) && isFinite(+q.get(k))) state.p[k] = +q.get(k);

$('comm').innerHTML = data.communities.map((x) => `<option value="${x.id}">${x.name} (${x.primary_highway})</option>`).join('');
const host = $('params');
for (const [k, [, lo, hi, step, unit, label, kind, note]] of Object.entries(PARAMS)) {
  const d = document.createElement('div'); d.className = 'ctl';
  d.innerHTML = `<label for="p-${k}">${label} <span class="v" id="pv-${k}"></span></label><input type="range" id="p-${k}" min="${lo}" max="${hi}" step="${step}"><div class="src"><span class="kind ${kind}">${kind}</span> ${note}</div>`;
  host.appendChild(d);
  $('p-' + k).oninput = () => { state.p[k] = +$('p-' + k).value; render(); };
}
$('comm').onchange = () => { state.cId = $('comm').value; render(); };
$('reset').onclick = () => { state.p = defaults(); render(); };

function render() {
  $('comm').value = state.cId;
  for (const [k, [, , , , unit]] of Object.entries(PARAMS)) {
    $('p-' + k).value = state.p[k];
    $('pv-' + k).textContent = unit === 'share' ? fmt.pct(state.p[k], 0) : unit === 'mode' ? (Math.round(state.p[k]) === 1 ? 'On (1.65×)' : 'Off (1 lane)') : `${fmt.n(state.p[k], state.p[k] % 1 ? 1 : 0)} ${unit}`;
  }
  const base = defaults(), u = new URLSearchParams({ c: state.cId });
  for (const [k, v] of Object.entries(state.p)) if (v !== base[k]) u.set(k, v);
  history.replaceState(null, '', '?' + u.toString());

  const comm = data.byId[state.cId], r = evaluateCommunity(comm, state.p), [cls, word] = badge(r.tier);
  $('title').textContent = comm.name;
  $('lede').textContent = comm.note;

  const kpis = [
    [`${r.vulnerabilityScore}/100`, 'evacuation vulnerability index', cls],
    [`${fmt.n(r.queueClearanceHrs, 1)} h`, `queue clearance (${fmt.n(r.vehicles, 0)} veh)`, cls === 'bad' ? 'bad' : ''],
    [`${fmt.n(r.effectivePop, 0)}`, `effective population (${comm.pop_2021} resident)`, ''],
    [comm.alt_km == null ? 'NO PAVED ALT' : `${fmt.n(r.detourMultiplier, 2)}× (${comm.alt_km} km)`, `vs ${comm.primary_km} km primary`, r.isolated ? 'bad' : ''],
    [`${fmt.n(r.effectiveVph, 0)} vph`, 'smoke-adjusted bottleneck flow', ''],
    [`${comm.drivebc_events}`, `DriveBC archive events on ${comm.primary_highway}`, ''],
  ];
  $('kpis').innerHTML = kpis.map(([b, s, c]) => `<div class="kpi ${c}"><b>${b}</b><span>${s}</span></div>`).join('') +
    `<div class="kpi"><b><span class="chip ${cls}">${word}</span></b><span>${comm.hist_closure_days} documented major closure days</span></div>`;

  queueCurveSvg(clear($('queue-curve')), comm, state.p);
  hBars(clear($('dist-chart')), [
    ['Primary to Hub', comm.primary_km, COL.teal, `OSRM shortest drive to ${comm.evac_hub}: ${comm.primary_km} km (${comm.primary_min} min)`],
    ['Alternate Paved Exit', comm.alt_km, COL.terra, comm.alt_km ? `Forced bypass route: ${comm.alt_km} km (${comm.alt_min} min)` : 'No alternate paved highway exists'],
    ['Hazard Exposure Corridor', comm.hazard_exposure_km, COL.ochre, 'Canyon/flood/high-wildfire exposure length'],
  ], { W: 540, left: 165, unit: (v) => `${fmt.n(v, 0)} km` });
}
render();
