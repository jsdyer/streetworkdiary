import { test } from "node:test";
import assert from "node:assert/strict";
import { counts } from "../web/model.mjs";
test("closures, details and elapsed days use independent fields", () => {
  const rows = [
    [1, "A", "B", "D", "OPEN", null, false, ["a"], false],
    [2, "A", "B", "D", "CLOSED", 0, true, [], false],
    [3, "A", "B", "D", "CLOSED", null, false, [], false],
  ];
  assert.deepEqual(counts(rows), {
    total: 3,
    closed: 2,
    detail: 1,
    resolution: 1,
    elapsed: 0,
  });
});

import {duration, records, measures, matches, outcomeChoices} from '../web/model.mjs';

test('Vancouver status is distinct from service and a referral', () => {
  const rows = [
    {status: 'Close', reason: 'Service provided'},
    {status: 'Close', reason: 'Referred to another service group'},
    {status: 'Close', reason: 'Further action has been planned'},
    {status: 'Open', reason: 'N/A'},
  ];
  assert.deepEqual(measures('vancouver', rows), [3, 1, 1]);
  assert.equal(rows.filter(r => matches(r, 'reason:Service provided')).length, 1);
  assert.equal(rows.filter(r => matches(r, 'status:Close')).length, 3);
  assert.equal(outcomeChoices(rows).length, 7);
});

test('Calendar days handle DST changes and ignore invalid close dates', () => {
  const start = {date: '2025-03-09', status: 'Close'};
  assert.equal(duration('vancouver', {...start, closed: '2025-03-10'}), 1);
  assert.equal(duration('vancouver', {...start, closed: '2025-03-09'}), 0);
  assert.equal(duration('vancouver', {...start, closed: '2025-03-08'}), null);
  assert.equal(duration('vancouver', {...start, closed: null}), null);
  assert.equal(duration('vancouver', {...start, closed: '2025-03-10', status: 'Open'}), null);
});

test('Toronto keeps distinct statuses and never infers a duration', () => {
  const rows = ['Completed','Completed','Closed','Cancelled','In Progress'].map(status => ({status}));
  assert.deepEqual(measures('toronto', rows), [1, 2, 1]);
  assert.ok(rows.every(r => duration('toronto', r) === null));
  assert.equal(outcomeChoices(rows).length, 5);
});

test('Earlier Cityworks arrays retain their overlapping measures', () => {
  const rows = records('halifax', [
    [11, 'Litter', 'Halifax', '2025-01-05', 'CLOSED', 2.5, true, ['field'], true],
    [12, 'Litter', 'Halifax', '2025-01-06', 'OPEN', null, false, [], false],
  ]);
  assert.deepEqual(measures('halifax', rows), [1, 1, 1]);
  assert.deepEqual(rows[0].issues, []);
  assert.equal(duration('halifax', rows[0]), 2.5);
});

import {readFileSync} from 'node:fs';
import {cities, closureSeries, curvePath, snapshotAt} from '../web/model.mjs';

test('Halifax April 2025 fixed intake reconciles the published elapsed values', () => {
  const data = JSON.parse(readFileSync(new URL('../web/data/requests.json', import.meta.url)));
  const rows = records('halifax', data.periods.find(p => p.start === '2025-04-01').rows)
    .filter(r => r.type === cities.halifax.type);
  const s = closureSeries('halifax', rows, data.sourceThrough);
  assert.equal(s.total,142);
  assert.deepEqual([7,30,90].map(d => snapshotAt(s,d).closed),[136,141,141]);
  assert.equal(s.times.at(-1),107.38);
  assert.equal(snapshotAt(s,107).later,1);
  assert.equal(snapshotAt(s,108).closed,142);
});

test('recent intakes, unknowns, later closures and on-time closures partition every selection', () => {
  const cases = [
    {date:'2025-01-02',status:'CLOSED',days:7},
    {date:'2025-01-02',status:'CLOSED',days:7.01},
    {date:'2025-01-09',status:'CLOSED',days:0.3},
    {date:'2025-01-03',status:'OPEN'},
    {date:'2025-01-02',status:'HOLD'},
    {date:'2025-01-01',status:'CLOSED',days:null},
    {date:'2025-01-01',status:'CLOSED',days:-3},
    {date:'2025-02-30',status:'OPEN'}
  ];
  const series = closureSeries('halifax',cases,'2025-01-10');
  assert.deepEqual(snapshotAt(series,7),{closed:2,later:1,recent:1,outstanding:1,unknown:3});
  for (let day = 0; day <= series.max; day++)
    assert.equal(Object.values(snapshotAt(series,day)).reduce((a,b)=>a+b,0),cases.length);
  assert.equal(closureSeries('toronto',cases,'2025-01-10'),null);
  assert.equal(curvePath(closureSeries('halifax',[],'2025-01-10')),'M0 100H100');
});

test('Vancouver distinguishes local dates, same-day closures and invalid dates', () => {
  const records = [
    {date:'2025-03-09',closed:'2025-03-09',status:'Close'},
    {date:'2025-03-09',closed:'2025-03-09',status:'Close'},
    {date:'2025-03-09',status:'Open'},
    {date:'2025-02-30',closed:'2025-03-09',status:'Close'}
  ];
  const s = closureSeries('vancouver',records,'2025-03-10');
  assert.deepEqual(snapshotAt(s,1),{closed:2,later:0,recent:0,outstanding:1,unknown:1});
  assert.equal(snapshotAt(s,2).recent,1);
  assert.equal(curvePath(s),'M0 100H0V50H100');
});
