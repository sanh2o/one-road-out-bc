import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { defaults, evaluateAll } from '../web/js/model.js';

const root = new URL('..', import.meta.url);
const data = JSON.parse(readFileSync(new URL('web/data/study.json', root)));
const res = evaluateAll(data.communities, defaults());

const rows = res.rows.map(({ c, r }) => ({
  id: c.id,
  name: c.name,
  highway: c.primary_highway,
  exits: c.paved_exits,
  effective_pop: Math.round(r.effectivePop),
  vehicles: Math.round(r.vehicles),
  queue_hrs: r.queueClearanceHrs.toFixed(1),
  primary_km: c.primary_km,
  alt_km: c.alt_km == null ? 'NONE' : c.alt_km,
  detour_mult: r.detourMultiplier == null ? 'ISOLATED' : r.detourMultiplier.toFixed(2) + 'x',
  drivebc_events: c.drivebc_events,
  score: r.vulnerabilityScore,
}));

mkdirSync(new URL('results/', root), { recursive: true });
const keys = Object.keys(rows[0]);
writeFileSync(new URL('results/results.csv', root), [keys.join(','), ...rows.map((r) => keys.map((k) => `"${r[k]}"`).join(','))].join('\n') + '\n');
let md = `# Reference Results — One Road Out · BC Evacuation Redundancy\n\n| Community | Corridor | Exits | Summer Pop | Queue Clearance | Primary → Alt km | DriveBC Events | Score |\n|---|---|---:|---:|---:|---|---:|---:|\n`;
for (const r of rows) {
  md += `| ${r.name} | ${r.highway} | ${r.exits} | ${r.effective_pop} | ${r.queue_hrs} h | ${r.primary_km} → ${r.alt_km} (${r.detour_mult}) | ${r.drivebc_events} | ${r.score} |\n`;
}
writeFileSync(new URL('results/RESULTS.md', root), md);
console.log(`wrote ${rows.length} rows`);
