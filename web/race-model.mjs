import {dateLabel, formatted, units} from './pothole-model.mjs';

// Each question compares the first and second months using the same measure.
// Each date names an archived monthly row, with one row per calendar month.
export const rounds = [
  ['2012-04','2013-04','reported'],
  ['2012-04','2012-05','paid'],
  ['2012-05','2012-07','cents'],
  ['2011-03','2011-04','reported'],
  ['2013-04','2014-04','paid'],
  ['2014-11','2014-12','cents']
];

export function available(rows, presets=rounds) {
  const dates = new Set(rows.map(r=>r.date));
  return presets.filter(([a,b,metric]) =>
    dates.has(a) && dates.has(b) && a!==b && Object.hasOwn(units,metric));
}

export function state(rows, params, presets) {
  const starter = available(rows,presets)[0] ?? [rows[0].date,rows[1].date,'reported'];
  const pair = (params.get('road') || '').split(',');
  const metric = params.get('measure') || 'reported';
  const valid = pair.length===2 && available(rows,[[...pair,metric]]).length===1;
  const [a,b,key] = valid ? [...pair,metric] : starter;
  return {a,b,key,revealed:valid && params.get('view')==='reveal',invalid:params.has('road') && !valid};
}

export function gameLink({a,b,key,revealed}) {
  return `?road=${a},${b}&measure=${key}&view=${revealed?'reveal':'play'}`;
}

// Use other real observations, preferring the same calendar month.  All
// three values are distinct even when many rows have no payout.
export function choices(rows, {a,b,key}) {
  const target = rows.find(r=>r.date===b);
  const pool = rows.filter(r=>r.date!==a && r.date!==b);
  const month = b.slice(5);
  const sameMonth = pool.filter(r=>r.date.endsWith(month));
  const values = new Set([target[key]]);
  // Offset by month so the first year doesn't supply every distractor.
  for (const list of [sameMonth,pool]) {
    for (let i=0;i<list.length;i++) {
      values.add(list[(i+Number(month))%list.length][key]);
      if (values.size===3) return [...values].sort((x,y)=>x-y);
    }
  }
  return [...values].sort((x,y)=>x-y);
}

export function comparison(rows, {a,b,key}) {
  const [left,right] = [a,b].map(date=>rows.find(r=>r.date===date));
  const x = left[key], y = right[key];
  const top = Math.max(x,y);
  const pair = [left,right].map(row => ({
    ...row, month:dateLabel(row.date), value:formatted(row[key],key),
    share:top ? row[key]/top : 0
  }));
  let title;
  const multiple = x>0 && y>=2*x ? y/x : 0;
  if (multiple) {
    const factor = multiple.toLocaleString('en-CA',{maximumFractionDigits:1});
    const what = key==='reported' ? 'as many claims' : key==='paid' ? 'as many paid claims' : 'as much paid';
    title = factor+'× '+what;
  } else if (x===y) title='An exact tie';
  else {
    const diff = Math.abs(x-y);
    const noun = key==='cents' ? ' paid' : (key==='paid' ? ' paid' : '')+(diff===1?' claim':' claims');
    title = formatted(diff,key)+(y>x ? ' more' : key==='cents' ? ' less':' fewer')+noun;
  }
  return {pair,title};
}
