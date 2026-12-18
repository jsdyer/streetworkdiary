export function median(values) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length
    ? (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
    : null;
}
export function counts(rows) {
  const closed = rows.filter((r) => r[4] === "CLOSED");
  return {
    total: rows.length,
    closed: closed.length,
    detail: rows.filter((r) => r[7].length).length,
    resolution: rows.filter((r) => r[6]).length,
    elapsed: median(closed.map((r) => r[5])),
  };
}

export function records(city, rows) {
  if (city !== 'halifax') return rows;
  return rows.map(([id, type, area, date, status, days, resolution, fields, order, issues = []]) =>
    ({id, type, area, date, status, days, resolution, fields, order, issues}));
}

export const cities = {
  halifax: {
    name: 'Halifax', file: 'requests', unit: 'community', plural: 'communities',
    type: 'Street Surface Maintenance', centre: [44.68, -63.56], clock: 'UTC',
    metrics: ['Marked closed', 'Resolution recorded', 'Custom details recorded'],
    headings: ['Closed', 'With resolution', 'With detail'],
    caution: 'Cityworks can close a request after a referral. A resolution entry means the field contains text. Neither proves that a crew finished a repair.',
    coverage: 'The same request can have a closure, a resolution entry and custom details. Each column counts it once.',
  },
  vancouver: {
    name: 'Vancouver', file: 'vancouver', unit: 'local area', plural: 'local areas',
    type: 'Pothole Case', centre: [49.26, -123.12], clock: 'Vancouver time',
    metrics: ['Marked “Close”', 'Service provided', 'Further action planned'],
    headings: ['Close', 'Service provided', 'Action planned'],
    caution: 'A case can close with further action still planned. “Service provided” is the City’s stated reason for closing a case. It does not verify a specific repair.',
    coverage: 'The first column counts the status “Close”. The next two count selected closure reasons within those cases. Other reasons include referrals and issues the City could not locate.',
  },
  toronto: {
    name: 'Toronto', file: 'toronto', unit: 'ward', plural: 'wards',
    type: 'Road Pothole / Road Damage', centre: [43.71, -79.38], clock: 'as published',
    metrics: ['Marked “Closed”', 'Marked “Completed”', 'Cancelled'],
    headings: ['Closed', 'Completed', 'Cancelled'],
    caution: 'Toronto reports “Closed” and “Completed” as separate statuses. A completed service request does not establish which repairs took place.',
    coverage: 'These statuses are mutually exclusive. Other rows can include “New” and “In Progress”. Each annual file shows statuses as published in that edition.',
  }
};

export function duration(city, row) {
  if (city === 'halifax') return row.status === 'CLOSED' && Number.isFinite(row.days) && row.days >= 0 ? row.days : null;
  if (city !== 'vancouver' || row.status !== 'Close' || !row.closed) return null;
  // ISO dates refer to local calendar days. Never divide elapsed local time
  // across a clock change or infer hours from a date-only closure field.
  const days = calendarDay(row.closed) - calendarDay(row.date);
  return Number.isInteger(days) && days >= 0 ? days : null;
}

export function measures(city, rows) {
  const n = (status, reason) => rows.filter(r =>
    r.status === status && (!reason || r.reason === reason)).length;
  if (city === 'toronto') return [n('Closed'), n('Completed'), n('Cancelled')];
  if (city === 'vancouver') return [n('Close'), n('Close', 'Service provided'), n('Close', 'Further action has been planned')];
  return [n('CLOSED'), rows.filter(r => r.resolution).length, rows.filter(r => r.fields.length).length];
}

export function outcomeChoices(rows) {
  const options = [['', 'All outcomes']];
  for (const key of ['status', 'reason']) {
    const values = [...new Set(rows.map(r => r[key]).filter(Boolean))].sort();
    for (const value of values)
      options.push([key + ':' + value, (key === 'status' ? 'Status · ' : 'Reason · ') + value]);
  }
  return options;
}

export function matches(row, outcome) {
  return !outcome || outcome === 'status:' + row.status || outcome === 'reason:' + row.reason;
}

// Validate the stored calendar date. Date.parse alone normalizes e.g. 2025-02-30.
function calendarDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === value ? ms / 86400000 : NaN;
}

// A closure with a valid duration supplies its own evidence, even for a recent request.
// For other rows we use the newest source intake as a conservative observation date.
export function closureSeries(city, rows, sourceThrough) {
  if (city !== 'halifax' && city !== 'vancouver') return null;
  const times = [], observed = [];
  const cutoff = calendarDay(sourceThrough);
  let unknown = 0;
  for (const row of rows) {
    const d = duration(city, row);
    const age = cutoff - calendarDay(row.date);
    if (d !== null) times.push(d);
    else if (!Number.isFinite(age) || age < 0 ||
      !(city === 'halifax' ? ['OPEN', 'HOLD'].includes(row.status) : row.status === 'Open' && !row.closed)) unknown++;
    // The Halifax archive retains intake dates but no time of day. Only count whole
    // elapsed days guaranteed between the intake and the beginning of the cutoff.
    else observed.push(Math.max(0, age - Number(city === 'halifax')));
  }
  times.sort((a,b) => a-b);
  return {times, observed, unknown, total: rows.length, max: Math.max(90, Math.ceil(times.at(-1) ?? 0))};
}

export function snapshotAt(series, day) {
  const closed = series.times.filter(t => t <= day).length;
  const recent = series.observed.filter(age => age < day).length;
  return {closed, later: series.times.length - closed, recent,
    outstanding: series.observed.length - recent, unknown: series.unknown};
}

export function curvePath({times, total, max}) {
  const height = n => 100 * (1 - n / (total || 1));
  let line = 'M0 100';
  for (let i = 0; i < times.length; i++) {
    const day = times[i];
    while (times[i+1] === day) i++;
    line += 'H' + (100 * day / max) + 'V' + height(i+1);
  }
  return line + 'H100';
}
