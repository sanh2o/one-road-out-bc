import { renderChrome, fmt, COL, svg, text, scale, hBars, clear, hover } from './kit.js';
import { defaults, evaluateCommunity, evaluateAll } from './model.js';

export const REPO = 'https://github.com/sanh2o/one-road-out-bc';
export async function loadData() {
  const d = await (await fetch('data/study.json')).json();
  d.byId = Object.fromEntries(d.communities.map((c) => [c.id, c]));
  return d;
}
export function chrome(active) {
  renderChrome({
    brandMain: 'One Road Out', brandSub: '· BC Evacuation', repo: REPO,
    tabs: [['index', 'index.html', 'Communities'], ['calc', 'calculator.html', 'Calculator'], ['methods', 'methods.html', 'Methods &amp; sources']],
    active,
    footerHtml: `Independent evacuation &amp; road-redundancy audit under <a href="https://sanh2o.github.io/">sanh2o / TeraCanada</a>. OSRM/OSM (ODbL) + DriveBC Open511. Model in <a href="${REPO}/blob/main/web/js/model.js">model.js</a>.`,
  });
}
export function badge(tier) {
  return tier === 'single-exit' ? ['bad', 'single paved exit'] : tier === 'long-detour' ? ['warn', 'detour >= 2.2x'] : ['info', 'multi-corridor'];
}
export function queueCurveSvg(host, comm, params, { W = 540, H = 220 } = {}) {
  const smokes = [0, 10, 20, 30, 40, 50, 60];
  const pts1 = smokes.map((s) => ({ s, h: evaluateCommunity(comm, { ...params, smoke_derate_pct: s, contraflow: 0 }).queueClearanceHrs }));
  const pts2 = smokes.map((s) => ({ s, h: evaluateCommunity(comm, { ...params, smoke_derate_pct: s, contraflow: 1 }).queueClearanceHrs }));
  const L = 52, R = 18, T = 20, B = 32;
  const maxH = Math.max(10, ...pts1.map((x) => x.h)) * 1.1;
  const xS = scale(0, 60, L, W - R), yS = scale(0, maxH, H - B, T);
  const el = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  svg('polyline', { points: pts1.map((x) => `${xS(x.s)},${yS(x.h)}`).join(' '), fill: 'none', stroke: COL.terra, 'stroke-width': 2.5 }, el);
  svg('polyline', { points: pts2.map((x) => `${xS(x.s)},${yS(x.h)}`).join(' '), fill: 'none', stroke: COL.teal, 'stroke-width': 2.2, 'stroke-dasharray': '5 3' }, el);
  pts1.forEach((x) => {
    const c = svg('circle', { cx: xS(x.s), cy: yS(x.h), r: 3.5, fill: COL.terra }, el);
    hover(c, `<b>${x.s}% smoke derate</b><br>1-lane queue: ${fmt.n(x.h, 1)} h<br>Contraflow: ${fmt.n(x.h / 1.65, 1)} h`);
    text(el, xS(x.s), H - 10, `−${x.s}%`, { 'text-anchor': 'middle', class: 'lbl' });
  });
  text(el, L, T, 'Queue clearance time (hours) vs. smoke derate', { class: 'lbl' });
  text(el, W - R, T, 'Terracotta = 1 lane · Teal dashed = contraflow', { 'text-anchor': 'end', class: 'lbl', fill: COL.muted });
  host.appendChild(el);
}
export { fmt, COL, svg, text, scale, hBars, clear, hover, defaults, evaluateCommunity, evaluateAll };
