import {by} from './common.mjs';

const params = new URLSearchParams(location.search);
const map = ['city','week','type','outcome','area','days'].some(k=>params.has(k))
  || ['#week','#report-title','#closures','#comparison','#records','#map-heading'].includes(location.hash);
const calendar = ['payoutMonth','payoutBy'].some(k=>params.has(k)) || location.hash==='#potholes';

// Loading a city map contacts OpenStreetMap. The game and stand-alone
// Edmonton calendar only need the local historical record.
by('meta').hidden=!map;
by('potholes').hidden=by('pot-loading').hidden=!(map || calendar);
if (map) {
  by('pot-link').href='#potholes';
  await Promise.all([import('./app.mjs'),import('./potholes.mjs')]);
} else if (calendar) {
  by('pot-link').setAttribute('aria-current','page');
  by('return-map').href='?city=halifax';
  by('return-map').textContent='Open the Halifax request map →';
  await import('./potholes.mjs');
} else {
  by('play-link').setAttribute('aria-current','page');
  by('road').hidden=false;
  await import('./race.mjs');
}
