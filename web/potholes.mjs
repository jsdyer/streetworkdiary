import {dateLabel,months,units,formatted,stats} from './pothole-model.mjs';
const $=id=>document.getElementById('pot-'+id);
const node=(tag,text,cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const options=new URL(location.href).searchParams;
const calendar=$('calendar'), seek=$('seek');
const buttons={reported:$('claims'),paid:$('paid'),cents:$('amount')};
let metric=Object.hasOwn(units,options.get('payoutBy'))?options.get('payoutBy'):'reported';
try{
  const res=await fetch('./data/potholes.json');
  if(!res.ok)throw Error();
  const {rows,example,retrieved,csv}=await res.json();
  let index=rows.findIndex(r=>r.date===options.get('payoutMonth'));
  if(index<0)index=rows.findIndex(r=>r.date===example);
  const years=[...new Set(rows.map(r=>r.date.slice(0,4)))];
  const positions=[];
  calendar.style.setProperty('--years',years.length);
  function place(item,m,y){
    item.style.setProperty('--mon',m);
    item.style.setProperty('--yr',y);
    calendar.append(item);
  }
  years.forEach((y,i)=>place(node('span',y),1,i+2));
  months.forEach((m,i)=>place(node('span',m.slice(0,3)),i+2,1));
  rows.forEach((r,i)=>{
    const b=node('button','','pothole');
    b.append(node('span',''));
    b.onclick=()=>select(i);
    b.onkeydown=event=>{
      const small=matchMedia('(max-width:760px)').matches;
      const offsets=small?{ArrowLeft:-12,ArrowRight:12,ArrowUp:-1,ArrowDown:1}
                         :{ArrowLeft:-1,ArrowRight:1,ArrowUp:-12,ArrowDown:12};
      if(!Object.hasOwn(offsets,event.key))return;
      event.preventDefault();
      const next=i+offsets[event.key];
      if(positions[next]){select(next);positions[next].focus();}
    };
    positions.push(b);
    place(b,+r.date.slice(5)+1,years.indexOf(r.date.slice(0,4))+2);
  });
  seek.max=rows.length-1;
  seek.oninput=()=>select(+seek.value);
  function select(i,save=true){
    index=i;
    seek.value=i;
    const r=rows[i], name=dateLabel(r.date);
    seek.setAttribute('aria-valuetext',name);
    $('van').style.setProperty('--travel',100*i/(rows.length-1)+'%');
    for(const [j,b] of positions.entries()){
      b.setAttribute('aria-pressed',j===i);
      b.tabIndex=j===i?0:-1;
    }
    const year=r.date.slice(0,4), annual=stats(rows,metric,year);
    $('month').replaceChildren(node('strong',name),node('span',r.reported+' reported'),
      node('span',r.paid+' paid'),node('span',r.unpaid+' unpaid'),node('strong',formatted(r.cents,'cents')+' paid'));
    $('annual').textContent=year+' · '+formatted(annual.total,metric)+' '+units[metric]+'. Highest in '+annual.peaks.map(x=>dateLabel(x.date).split(' ')[0]).join(', ')+' ('+formatted(annual.max,metric)+').';
    $('record').href=csv;
    $('record').textContent='City CSV · row '+r.line+' ↗';
    $('flag').hidden=!(r.paid>0 && r.cents===0);
    if(save){
      const url=new URL(location.href);
      url.searchParams.set('payoutMonth',r.date);
      url.searchParams.set('payoutBy',metric);
      url.hash='potholes';
      history.replaceState(null,'',url);
    }
  }
  function draw(save=true){
    const {peaks,max}=stats(rows,metric);
    for(const [key,b] of Object.entries(buttons)){
      b.setAttribute('aria-pressed',key===metric);
      b.onclick=()=>{metric=key;draw();};
    }
    for(const [i,b] of positions.entries()){
      const row=rows[i];
      b.style.setProperty('--disc',max?Math.sqrt(row[metric]/max):0);
      b.title=dateLabel(row.date)+' · '+formatted(row[metric],metric)+' '+units[metric];
      b.setAttribute('aria-label',b.title);
    }
    $('peak').textContent='Jump to peak · '+dateLabel(peaks[0].date)+' · '+formatted(max,metric);
    $('peak').onclick=()=>select(rows.indexOf(peaks[0]));
    select(index,save);
  }
  $('jump').onclick=()=>select(rows.findIndex(r=>r.date==='2012-04'));
  $('archive').textContent=rows.length+' months · City of Edmonton · retrieved '+retrieved;
  draw(false);
  $('loading').hidden=true;
  $('explorer').hidden=false;
  if(location.hash==='#potholes')document.getElementById('potholes').scrollIntoView();
}catch{
  $('loading').textContent='Could not load the calendar. The original City of Edmonton table is linked below.';
}
