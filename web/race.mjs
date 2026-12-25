import {dateLabel, units, formatted, stats} from './pothole-model.mjs';
import {available, state, comparison, choices, gameLink} from './race-model.mjs';
import {by,el} from './common.mjs';

const get = id => by('road-'+id);
const set = (id, value) => get(id).textContent = value;
const calendar = (date,key) => `?payoutMonth=${date}&payoutBy=${key}#potholes`;
const asks = {
  reported:'How many pothole claims did Edmonton record',
  paid:'How many pothole claims were paid',
  cents:'How much did Edmonton pay on pothole claims'
};

function start({rows, csv, retrieved}) {
  if (!rows || rows.length<2) throw Error('Missing monthly records');
  const rounds = available(rows);
  const race = state(rows,new URLSearchParams(location.search));
  const lanes = [...get('lanes').querySelectorAll('.runway')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const years = [...new Set(rows.map(r=>r.date.slice(0,4)))];
  get('csv').href=csv;
  set('edition',years[0]+'–'+years.at(-1)+' · Retrieved '+retrieved);
  for (const y of years) get('year').add(new Option(y,y));
  for (const {date} of rows) {
    for (const id of ['a','b']) get(id).add(new Option(dateLabel(date),date));
  }

  function peaks() {
    const cards = Object.keys(units).map(key=>{
      const {peaks,max} = stats(rows,key,get('year').value);
      const card = el('div');
      card.append(el('span',units[key]),el('b',formatted(max,key)));
      const bars = el('div');
      bars.className='year-bars';
      bars.setAttribute('aria-hidden','true');
      for (const month of rows.filter(r=>r.date.startsWith(get('year').value))) {
        const bar = el('i');
        bar.title=dateLabel(month.date)+' · '+formatted(month[key],key);
        bar.style.height=(max ? month[key]/max*100 : 0)+'%';
        if (month[key]===max) bar.className='highest';
        bars.append(bar);
      }
      card.append(bars);
      for (const row of peaks) {
        const link = el('a',dateLabel(row.date)+' →');
        link.href=calendar(row.date,key);
        card.append(link);
      }
      return card;
    });
    get('peaks').replaceChildren(...cards);
  }

  function receipts(pair) {
    get('receipts').replaceChildren(...pair.map(row=>{
      const card = el('article'), link = el('a','Calendar · CSV row '+row.line+' →');
      link.href=calendar(row.date,race.key);
      card.append(el('h3',row.month),
        el('span',`${row.reported} reported · ${row.paid} paid · ${row.unpaid} unpaid`),
        el('b',formatted(row.cents,'cents')+' paid'),link);
      if (row.cents===0 && row.paid>0) card.append(el('small','The city records a paid claim and zero dollars.'));
      return card;
    }));
    if (get('year').dataset.origin!==race.a) {
      get('year').dataset.origin=race.a;
      get('year').value=race.a.slice(0,4);
    }
    peaks();
  }

  function run(pair) {
    const scale = Math.max(...pair.map(row=>row[race.key]));
    get('replay').hidden = reduced.matches || !race.revealed || scale===0;
    set('scale',!race.revealed?'Pick an answer to start the trucks.':
      scale?'Longer stripe = larger total. Full length is '+formatted(scale,race.key)+'.':'Both months have a zero total.');
    for (const lane of lanes) lane.style.setProperty('--end','0%');
    get('lanes').classList.remove('running');
    if (!race.revealed) return;
    // Commit the starting positions so replay also runs when a month is unchanged.
    get('lanes').getBoundingClientRect();
    get('lanes').classList.add('running');
    lanes.forEach((lane,i)=>lane.style.setProperty('--end',100*pair[i].share+'%'));
  }

  function describe(row,key) {
    const label = row[key]===1 ? units[key].replace('claims','claim') : units[key];
    return row.month+' · '+row.value+' '+label+'.';
  }

  function display(pick=null, focus=false) {
    const {pair,title} = comparison(rows,race);
    const [left,right] = pair;
    const {key,revealed} = race;
    for (const id of ['a','b']) get(id).value=race[id];
    for (const metric of Object.keys(units)) {
      get(metric).setAttribute('aria-pressed',String(key===metric));
    }
    set('note','');
    set('a-label',left.month);
    set('a-value',left.value);
    set('b-label',right.month);
    set('b-value',revealed?right.value:'?');
    get('guess').hidden=revealed;
    get('facts').hidden=get('answer').hidden=!revealed;
    const round=rounds.findIndex(([a,b])=>a===race.a && b===race.b);
    get('next').hidden=!rounds.length;
    set('next',round===rounds.length-1?'First round ↻':'Next round →');
    get('next').onclick=()=>{
      [race.a,race.b,race.key]=rounds[(round+1)%rounds.length];
      play();
    };
    if (!revealed) {
      set('question',asks[key]+' in '+right.month+'?');
      set('result',describe(left,key));
      const buttons = choices(rows,race).map(amount=>{
        const button = el('button',formatted(amount,key));
        button.onclick=()=>answer(amount);
        return button;
      });
      get('choices').replaceChildren(...buttons);
    } else {
      set('question',title);
      get('result').replaceChildren(describe(left,key),el('br'),describe(right,key));
      let feedback = '';
      if (pick!=null) {
        feedback = (pick===right[key]?'Right on the mark! ':'You chose '+formatted(pick,key)+'. ');
      }
      if (right.paid && !right.cents) feedback+='The city lists a paid claim but zero dollars.';
      else if (key==='reported') feedback+=right.paid+' paid and '+right.unpaid+' unpaid in '+right.month+'.';
      else if (key==='paid') feedback+=formatted(right.cents,'cents')+' paid in '+right.month+'.';
      else feedback+=right.paid+(right.paid===1?' claim':' claims')+' paid in '+right.month+'.';
      set('feedback',feedback);
      receipts(pair);
    }
    run(pair);
    get('replay').onclick=()=>run(pair);
    const url = gameLink(race);
    if (location.search!==url || location.hash) history.replaceState(null,'',url);
    if (focus) {
      get('question').focus({preventScroll:true});
      get('lanes').scrollIntoView({block:'nearest'});
    }
  }

  function settings(open) {
    get('settings').hidden=!open;
    get('choose').setAttribute('aria-expanded',String(open));
    if (open) {
      get('a').value=race.a;
      get('b').value=race.b;
      get('a').focus();
    }
  }
  function play() {
    settings(false);
    race.revealed=false;
    display(null,true);
  }
  function answer(amount=null) {
    settings(false);
    race.revealed=true;
    display(amount,true);
  }
  reduced.addEventListener('change',()=>run(comparison(rows,race).pair));
  get('year').onchange=peaks;
  get('skip').onclick=()=>answer();
  get('retry').onclick=play;
  get('choose').onclick=()=>settings(get('settings').hidden);
  get('settings').onsubmit=event=>{
    event.preventDefault();
    const [a,b]=[get('a').value,get('b').value];
    if (a===b) {
      set('note','Choose two different months.');
      get('b').focus();
      return;
    }
    Object.assign(race,{a,b});
    play();
  };
  get('share').onclick=async()=>{
    const href=new URL(gameLink(race),location.href).href;
    try {
      await navigator.clipboard.writeText(href);
      set('note','Link copied without your guess.');
    } catch {
      set('note',href);
    }
  };
  for (const key of Object.keys(units)) {
    get(key).onclick=()=>{
      if (key===race.key) return;
      race.key=key;
      display();
    };
  }
  get('loading').hidden=true;
  get('game').hidden=false;
  display();
  if (race.invalid) set('note','That pair is unavailable. Showing the opening round.');
}

try {
  const response = await fetch('./data/potholes.json');
  if (!response.ok) throw Error('Missing pothole archive');
  start(await response.json());
} catch (error) {
  get('loading').hidden=false;
  get('game').hidden=true;
  const link=el('a','City of Edmonton records');
  link.href='https://data.edmonton.ca/d/t2dn-x2z2';
  get('loading').replaceChildren('The claim totals could not be loaded. Try reloading, or open the ',link,'.');
  console.error(error);
}
