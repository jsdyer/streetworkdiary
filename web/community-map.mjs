import {streetMap} from './streets.mjs';

const colour = count => count > 20 ? '#82213f' : count > 5 ? '#ed691e' : '#ffda77';
export function communityMap(geometry, selectCommunity, city) {
  const map = L.map('community-map', {scrollWheelZoom:false, minZoom:6, maxZoom:18})
    .setView(city.centre,10);
  streetMap(map).addTo(map);
  L.control.scale({imperial:false}).addTo(map);
  const outlines = L.featureGroup().addTo(map);
  return function render(grouped) {
    map.invalidateSize({pan:false});
    outlines.clearLayers();
    let mapped = 0, communities = 0, total = 0;
    for (const [name, requests] of grouped) {
      const count = requests.length;
      total += count;
      if (!geometry[name]) continue;
      const text = document.createElement('span');
      text.textContent = name + ' · ' + count + (count === 1 ? ' request' : ' requests');
      L.geoJSON(geometry[name], {style:{color:'#572d27', weight:1.6, fillColor:colour(count), fillOpacity:.76}})
        .bindTooltip(text).on('click', () => selectCommunity(name)).addTo(outlines);
      communities++;
      mapped += count;
    }
    const bounds = outlines.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, {padding:[14,14], maxZoom:13, animate:false});
    else map.setView(city.centre,10,{animate:false});
    const status = document.getElementById('map-summary');
    status.textContent = mapped + ' of ' + total + ' selected requests mapped across ' + communities +
      ' ' + (communities === 1 ? city.unit : city.plural) + '.' +
      (total > mapped ? ' ' + (total-mapped) + (total-mapped === 1 ? ' request has' : ' requests have') + ' no matching named boundary.' : '');
  };
}
