export const months = 'January February March April May June July August September October November December'.split(' ');
export const dateLabel = key => months[+key.slice(5)-1]+' '+key.slice(0,4);
export const units = {reported:'claims reported', paid:'claims paid', cents:'amount paid'};
export const formatted = (amount,field) => field==='cents'
  ? (amount/100).toLocaleString('en-CA',{style:'currency',currency:'CAD'})
  : amount.toLocaleString('en-CA');
export function stats(rows,field,year=''){
  const period=rows.filter(r=>r.date.startsWith(year));
  const max=Math.max(...period.map(r=>r[field]));
  return {peaks:period.filter(r=>r[field]===max),max,total:period.reduce((s,r)=>s+r[field],0)};
}
