import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaults, evaluateCommunity, evaluateAll } from '../web/js/model.js';

const data = JSON.parse(readFileSync(new URL('../web/data/study.json', import.meta.url)));

test('1. Dataset loads all 16 BC communities and DriveBC snapshots', () => {
  assert.equal(data.communities.length, 16);
  assert.ok(data.drivebc_snapshot.total_records_parsed > 500);
});

test('2. Every community has valid OSRM primary distance & duration', () => {
  for (const c of data.communities) {
    assert.ok(c.primary_km > 20 && c.primary_min > 15, c.id);
  }
});

test('3. True single-exit communities are flagged isolated', () => {
  const singleIds = ['tofino_ucluelet', 'port_alberni', 'bella_coola', 'stewart', 'gold_river', 'tahsis'];
  for (const id of singleIds) {
    const c = data.communities.find((x) => x.id === id);
    const r = evaluateCommunity(c, defaults());
    assert.equal(r.isolated, true, id);
    assert.equal(r.tier, 'single-exit');
  }
});

test('4. Multi-exit corridors remain non-isolated and compute detour multiplier', () => {
  const w = data.communities.find((x) => x.id === 'whistler');
  const r = evaluateCommunity(w, defaults());
  assert.equal(r.isolated, false);
  assert.ok(r.detourMultiplier > 2.0, `expected >2x detour for Whistler, got ${r.detourMultiplier}`);
  assert.ok(r.detourExtraKm > 100);
});

test('5. Smoke derate monotonically increases queue clearance hours', () => {
  const pa = data.communities.find((x) => x.id === 'port_alberni');
  const a = evaluateCommunity(pa, { smoke_derate_pct: 0 });
  const b = evaluateCommunity(pa, { smoke_derate_pct: 30 });
  const c = evaluateCommunity(pa, { smoke_derate_pct: 55 });
  assert.ok(a.queueClearanceHrs < b.queueClearanceHrs && b.queueClearanceHrs < c.queueClearanceHrs);
});

test('6. Contraflow reversal reduces queue clearance hours by 1/1.65', () => {
  const w = data.communities.find((x) => x.id === 'whistler');
  const off = evaluateCommunity(w, { contraflow: 0 });
  const on = evaluateCommunity(w, { contraflow: 1 });
  assert.ok(on.queueClearanceHrs < off.queueClearanceHrs);
  assert.ok(Math.abs(off.queueClearanceHrs / on.queueClearanceHrs - 1.65) < 1e-6);
});

test('7. Summer visitor surge increases Tofino/Whistler evacuating vehicles', () => {
  const tof = data.communities.find((x) => x.id === 'tofino_ucluelet');
  const win = evaluateCommunity(tof, { season_factor: 0 });
  const aug = evaluateCommunity(tof, { season_factor: 1 });
  assert.ok(Math.abs(aug.vehicles / win.vehicles - tof.summer_mult) < 1e-6);
});

test('8. More persons per vehicle proportionally reduces evacuation vehicles', () => {
  const m = data.communities.find((x) => x.id === 'merritt');
  const r2 = evaluateCommunity(m, { persons_per_vehicle: 1.5 });
  const r3 = evaluateCommunity(m, { persons_per_vehicle: 3.0 });
  assert.ok(Math.abs(r2.vehicles / r3.vehicles - 2.0) < 1e-6);
});

test('9. Vulnerability scores are bounded within [0, 100]', () => {
  for (const c of data.communities) {
    const r = evaluateCommunity(c, { smoke_derate_pct: 60, season_factor: 1, lane_capacity_vph: 600 });
    assert.ok(r.vulnerabilityScore >= 0 && r.vulnerabilityScore <= 100);
  }
});

test('10. Archived DriveBC event counts are non-zero on major trunk corridors', () => {
  const hope = data.communities.find((x) => x.id === 'hope');
  const lyt = data.communities.find((x) => x.id === 'lytton');
  assert.ok(hope.drivebc_events > 20 && lyt.drivebc_events > 20);
});

test('11. evaluateAll returns isolated count = 6 and positive isolated population', () => {
  const res = evaluateAll(data.communities, defaults());
  assert.equal(res.isolatedCount, 6);
  assert.ok(res.isolatedPop > 40000);
  assert.ok(res.medianDetourMult > 1.5);
});

test('12. Higher evac speed lowers primary corridor travel time', () => {
  const bc = data.communities.find((x) => x.id === 'bella_coola');
  const slow = evaluateCommunity(bc, { evac_speed_kmh: 35 });
  const fast = evaluateCommunity(bc, { evac_speed_kmh: 70 });
  assert.ok(Math.abs(slow.travelHrs / fast.travelHrs - 2.0) < 1e-6);
});
