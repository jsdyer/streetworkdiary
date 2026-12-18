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
