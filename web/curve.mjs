import {by} from './common.mjs';
import {closureSeries, curvePath, snapshotAt} from './model.mjs';

export function closureChart(city, sourceThrough, params) {
  const supported = city !== 'toronto';
  by('closures').hidden = by('closure-jump').hidden = !supported;
  if (!supported) return () => {};
  const slider = by('deadline');
  const vancouver = city === 'vancouver';
  let day = /^\d{1,6}$/.test(params.get('days')) ? Number(params.get('days')) : 7;
  const presets = [...by('milestones').querySelectorAll('button')];
  const units = n => (vancouver ? ' calendar day' : ' day') + (n === 1 ? '' : 's');
  const fmt = v => v.toLocaleString('en-CA', {maximumFractionDigits: 2});
  by('closure-clock').textContent = vancouver
    ? 'Vancouver counts local calendar dates. Same-day closures count at day zero.'
    : 'Halifax uses elapsed days rounded to two decimals in the saved data.';
  by('observation').textContent = 'For requests without a recorded closure, we check how many days could have passed by ' +
    sourceThrough + ', the newest intake date in this source. ' +
    (vancouver ? 'We use local dates.' : 'We count only full intervening days because the saved Halifax intake dates omit the hour.') +
    ' “Too recent” means the selected interval may not have passed. A closure can reflect an administrative action or a referral. It does not establish that repairs took place.';

  function paint(series, choice) {
    day = Math.min(choice, series.max);
    slider.value = day;
    slider.setAttribute('aria-valuetext', day + units(day));
    by('day-value').textContent = day + units(day);
    const counts = snapshotAt(series, day);
    const share = 100 * counts.closed / (series.total || 1);
    by('by-day').textContent = fmt(counts.closed) + ' of ' + fmt(series.total);
    by('share').textContent = series.total ? (Math.round(10*share)/10) + '% of selected requests' : 'No requests selected';
    for (const name of ['later','recent','outstanding','unknown'])
      by('closure-' + name).textContent = fmt(counts[name]);
    by('curve-marker').style.left = (100 * day / series.max) + '%';
    by('curve-dot').style.bottom = share + '%';
    for (const button of presets)
      button.setAttribute('aria-pressed', String(Number(button.dataset.day) === day));
    const url = new URL(location.href);
    if (day === 7) url.searchParams.delete('days');
    else url.searchParams.set('days', day);
    history.replaceState(null, '', url);
  }
  return function update(rows, filtered) {
    const series = closureSeries(city, rows, sourceThrough);
    slider.max = series.max;
    const last = series.times.at(-1);
    by('slowest').textContent = last == null ? 'No valid closure times' : 'Longest recorded interval · ' + fmt(last) + units(last);
    by('day-max').textContent = series.max + units(series.max);
    by('curve-line').setAttribute('d', curvePath(series));
    by('curve-filter').hidden = !filtered;
    for (const button of presets) {
      const n = Number(button.dataset.day);
      button.querySelector('b').textContent = fmt(snapshotAt(series, n).closed);
      button.onclick = () => paint(series, n);
    }
    slider.oninput = () => paint(series, Number(slider.value));
    paint(series, day);
  };
}
