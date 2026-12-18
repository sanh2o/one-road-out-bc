import { chrome, loadData, fmt, COL, hBars, badge, defaults, evaluateAll } from './common.js';
chrome('index');
const data = await loadData();
const all = evaluateAll(data.communities, defaults());

hBars(document.getElementById('score-chart'), all.rows.slice(0, 10).map(({ c, r }) => [
  c.name, r.vulnerabilityScore, r.isolated ? COL.terra : r.tier === 'long-detour' ? COL.ochre : COL.teal,
  `<b>${c.name}</b> (${c.primary_highway})<br>Score: ${r.vulnerabilityScore}/100 · Exits: ${c.paved_exits}<br>Peak queue clearance: ${fmt.n(r.queueClearanceHrs, 1)} h`,
]), { W: 540, left: 165, unit: (v) => `${fmt.n(v, 0)}/100` });

hBars(document.getElementById('queue-chart'), [...all.rows].sort((a, b) => b.r.queueClearanceHrs - a.r.queueClearanceHrs).slice(0, 10).map(({ c, r }) => [
  c.name, r.queueClearanceHrs, r.isolated ? COL.terra : COL.indigo,
  `<b>${c.name}</b><br>August pop: ${fmt.n(r.effectivePop, 0)} (${fmt.n(r.vehicles, 0)} veh)<br>Clearance at ${fmt.n(r.effectiveVph, 0)} vph: ${fmt.n(r.queueClearanceHrs, 1)} h`,
]), { W: 540, left: 165, unit: (v) => `${fmt.n(v, 1)} h` });

document.getElementById('comm-rows').innerHTML = all.rows.map(({ c, r }) => {
  const [cls, word] = badge(r.tier);
  return `<tr>
    <td><a href="calculator.html?c=${c.id}"><strong>${c.name}</strong></a><div class="small">${c.region}</div></td>
    <td>${c.primary_highway}</td>
    <td><span class="chip ${cls}">${word}</span></td>
    <td class="n">${fmt.n(r.effectivePop, 0)}</td>
    <td class="n">${fmt.n(r.queueClearanceHrs, 1)} h</td>
    <td class="n">${c.alt_km == null ? '—' : `${c.primary_km} → ${c.alt_km} km (${fmt.n(r.detourMultiplier, 1)}×)`}</td>
    <td class="n">${c.drivebc_events}</td>
    <td class="n"><strong>${r.vulnerabilityScore}</strong></td>
  </tr>`;
}).join('');

document.getElementById('findings').innerHTML = [
  [`1. ${all.isolatedCount} communities sit behind a single paved exit`, `Around ${fmt.n(all.isolatedPop, 0)} peak summer residents and visitors in Tofino/Ucluelet, Port Alberni, Bella Coola, Stewart, Gold River, and Tahsis have zero paved alternate highways if rockfall or wildfire cuts their spur.`],
  ['2. Mountain detours exceed 2×–4× normal distance', `Even multi-exit towns face massive detours: closing Sea-to-Sky South forces Whistler onto a ${data.byId.whistler.alt_km} km Pemberton–Lillooet loop (2.5× distance) and Hope onto a ${data.byId.hope.alt_km} km Cascade bypass (4.2×).`],
  ['3. Smoke + tourism peaks overwhelm single-lane bottlenecks', 'In Port Alberni and Whistler, August visitor surges combined with 25% dense-smoke capacity derating turn 1-lane highway exits into 18–22 hour evacuation queues without contraflow.'],
].map(([t, b]) => `<div class="card"><h3>${t}</h3><p class="small" style="color:var(--ink2)">${b}</p></div>`).join('');
