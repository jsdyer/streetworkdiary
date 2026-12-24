import {closureChart} from './curve.mjs';
import {communityMap} from './community-map.mjs';
import {by, choices, el, row, csv} from './common.mjs';
import {cities, duration, matches, measures, median, outcomeChoices, records} from './model.mjs';

const params = new URLSearchParams(location.search);
const key = Object.hasOwn(cities, params.get('city')) ? params.get('city') : 'halifax';
const city = cities[key];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const unique = values => [...new Set(values)].sort((a, b) => a.localeCompare(b));
const allAreas = 'All ' + city.plural;
const format = n => n.toLocaleString('en-CA');
let data, drawMap, drawCurve, initial = true;

function period() {
  return data.periods.find(p => p.start === by('week').value);
}
function preferred(name, fallback = '') {
  return initial ? params.get(name) ?? fallback : by(name).value;
}
function setTypes() {
  const types = unique(period().rows.map(r => r.type));
  choices('type', [['', 'All request types'], ...types.map(v => [v, v])], preferred('type', city.type));
  setOutcomes();
}
function byType() {
  return period().rows.filter(r => !by('type').value || r.type === by('type').value);
}
function setOutcomes() {
  choices('outcome', outcomeChoices(byType()), preferred('outcome'));
  setAreas();
}
function matching() {
  return byType().filter(r => matches(r, by('outcome').value));
}
function setAreas() {
  const areas = unique(matching().map(r => r.area));
  choices('area', [['', allAreas], ...areas.map(v => [v, v])], preferred('area'));
  render();
}

function bar(label, count, total) {
  const share = total ? count / total : 0;
  const part = el('div');
  part.className = 'measure';
  const value = el('b', format(count) + (total ? ' · ' + Math.round(100 * share) + '%' : ''));
  const track = el('div'), fill = el('span');
  track.className = 'track';
  fill.style.width = (100 * share) + '%';
  track.append(fill);
  part.append(el('span', label), value, track);
  return part;
}
function report(selected) {
  const total = el('p', selected.length === 1 ? ' request' : ' requests');
  total.className = 'total';
  total.prepend(el('strong', format(selected.length)));
  by('report-title').textContent = by('area').value || allAreas;
  const metrics = measures(key, selected);
  const bars = city.metrics.map((label, i) => bar(label, metrics[i], selected.length));
  const time = el('p');
  time.className = 'time';
  if (key === 'toronto') {
    time.append(el('b', 'Time to completion unavailable'),
      el('small', 'The annual file gives only the creation date. File updated ' + period().editions.join(' and ') + '.'));
  } else {
    const valid = selected.map(r => duration(key, r)).filter(Number.isFinite);
    const days = median(valid);
    time.append(key === 'vancouver' ? 'Median calendar days to closure' : 'Median time to closure',
      el('strong', days === null ? 'Unavailable' : days.toLocaleString('en-CA', {maximumFractionDigits: 2}) + (days === 1 ? ' day' : ' days')),
      el('small', valid.length + ' closed ' + (valid.length === 1 ? 'request' : 'requests') + ' with valid dates'));
  }
  by('stats').replaceChildren(total, ...bars, time);
}

function selectArea(name) {
  by('area').value = name;
  render();
}
function comparison(selected) {
  const grouped = new Map();
  for (const r of selected) {
    if (!grouped.has(r.area)) grouped.set(r.area, []);
    grouped.get(r.area).push(r);
  }
  drawMap(grouped);
  by('all-communities').disabled = !by('area').value;
  by('summary').replaceChildren(...[...grouped]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([name, rows]) => {
      const tr = row([name, rows.length, ...measures(key, rows)]);
      if (name && !by('area').value) {
        const button = el('button', name);
        button.type = 'button';
        button.setAttribute('aria-label', 'Show ' + name + ' requests');
        button.onclick = () => {
          selectArea(name);
          by('area').focus();
        };
        tr.firstChild.replaceChildren(button);
      }
      return tr;
    }));
}
function litter(selected) {
  const issues = new Map();
  for (const r of selected)
    for (const issue of r.issues) issues.set(issue, (issues.get(issue) ?? 0) + 1);
  by('issue-coverage').textContent = selected.filter(r => r.issues.length).length + ' of ' +
    selected.length + ' selected requests have a recognized litter issue. A request can list more than one category.';
  by('issues').replaceChildren(...[...issues].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([issue, total]) => row([issue, total])));
  by('issue-table').hidden = issues.size === 0;
}
function details(selected) {
  const values = r => {
    if (key === 'halifax') return [r.id, r.date, r.area, r.type, r.status || 'Unreported',
      duration(key, r) ?? '—', r.resolution ? 'Yes' : 'No', r.fields.join(', ') || 'No matching row', r.issues.join(' / ') || '—'];
    const base = [r.date, r.area, r.type, r.status];
    return key === 'vancouver' ? [...base, r.reason || '—', r.closed || '—', duration(key, r) ?? '—'] : base;
  };
  by('rows').replaceChildren(...selected.map(r => row(values(r))));
  by('csv').onclick = () => {
    if (key === 'halifax') {
      csv('streetwork-' + period().start + '.csv', [
        ['request_id', 'category', 'community', 'received_utc', 'status', 'days_to_close',
          'resolution_present', 'custom_fields', 'work_order_flag', 'litter_issues', 'retrieved'],
        ...selected.map(r => [r.id, r.type, r.area, r.date, r.status, duration(key, r),
          r.resolution, r.fields.join(' / '), r.order, r.issues.join(' / '), data.retrieved]),
      ]);
      return;
    }
    const van = key === 'vancouver';
    const headers = van ? ['closure_reason', 'close_date', 'calendar_days_to_close'] : ['file_updates'];
    const licence = 'Contains information licensed under the Open Government Licence – ' + city.name + '.';
    csv('streetwork-' + key + '-' + period().start + '.csv', [
      ['city', van ? 'opened_vancouver' : 'created_as_published', van ? 'local_area' : 'ward', 'type', 'status',
        ...headers, 'retrieved', 'attribution'],
      ...selected.map(r => [city.name, r.date, r.area, r.type, r.status,
        ...(van ? [r.reason, r.closed, duration(key, r)] : [period().editions.join(' / ')]), data.retrieved, licence]),
    ]);
  };
}

function render() {
  const selected = matching().filter(r => !by('area').value || r.area === by('area').value);
  report(selected);
  drawCurve(selected, !!by('outcome').value);
  comparison(selected);
  if (key === 'halifax') litter(selected);
  details(selected);
  // Keep shareable links limited to the published filter choices.
  const url = new URL(location.href);
  const unavailable = [];
  for (const id of ['week', 'type', 'area', 'outcome']) {
    const value = by(id).value;
    const fallback = {week: data.periods[0].start, type: city.type}[id] ?? '';
    if (initial && params.has(id) && params.get(id) !== value) unavailable.push(id);
    if (value === fallback) url.searchParams.delete(id);
    else url.searchParams.set(id, value);
  }
  by('filter-note').hidden = !unavailable.length;
  if (unavailable.length) by('filter-note').textContent =
    'Some choices in this link are unavailable in the saved edition (' + unavailable.join(', ') +
    '). Review the filters shown below.';
  history.replaceState(null, '', url);
}

by(key).setAttribute('aria-current', 'page');
try {
  const res = await fetch('./data/' + city.file + '.json');
  if (!res.ok) throw Error('Missing city edition');
  data = await res.json();
  for (const p of data.periods) p.rows = records(key, p.rows);
  by('meta').textContent = city.name + ' · ' + format(data.count) + ' requests across ' + data.periods.length +
    ' selected weeks · Intake dates ' + (key === 'toronto' ? '' : 'in ') + city.clock +
    ' · Newest intake in source ' + data.sourceThrough + ' · Retrieved ' + data.retrieved + ' UTC';
  by('caution').textContent = city.caution;
  by('coverage').textContent = city.coverage + ' Percentages use the current selection. Newer requests have had less time to close.';
  by('area-label').textContent = cap(city.unit);
  by('compare-link').textContent = cap(city.plural);
  by('map-heading').textContent = 'Requests by ' + city.unit;
  by('comparison').textContent = 'Compare ' + city.plural;
  by('all-communities').textContent = 'Show all ' + city.plural;
  by('summary-head').replaceChildren(row([cap(city.unit), 'Requests', ...city.headings], true));
  const fields = ['Opened', cap(city.unit), 'Type', 'Status'];
  if (key === 'halifax') {
    fields.unshift('Request');
    fields.push('Days to close', 'Resolution entry', 'Published detail fields', 'Reported litter issue');
  } else if (key === 'vancouver') fields.push('Closure reason', 'Close date', 'Calendar days to close');
  by('rows-head').replaceChildren(row(fields, true));
  by('litter').hidden = key !== 'halifax';
  choices('week', data.periods.map(p => [p.start, p.start + ' to ' + p.end]), preferred('week', data.periods[0].start));
  by('week').onchange = setTypes;
  by('type').onchange = setOutcomes;
  by('outcome').onchange = setAreas;
  by('area').onchange = render;
  by('work').hidden = false;
  drawCurve = closureChart(key, data.sourceThrough, params);
  drawMap = communityMap(data.communities, selectArea, city);
  by('all-communities').onclick = () => {
    selectArea('');
    by('area').focus();
  };
  by('inspect').onclick = event => {
    event.preventDefault();
    by('records').querySelector('details').open = true;
    by('records').querySelector('summary').focus();
    by('records').scrollIntoView({block:'start'});
  };
  setTypes();
  initial = false;
  if (location.hash === '#potholes') by('potholes').scrollIntoView();
  if (location.hash === '#closures' && key !== 'toronto') by('closures').scrollIntoView();
} catch {
  by('work').hidden = true;
  by('meta').textContent = 'The ' + city.name + ' snapshot could not load. Try another city, open the sources below or reload.';
}
