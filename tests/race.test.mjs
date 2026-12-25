import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {available, choices, comparison, gameLink, rounds, state} from '../web/race-model.mjs';
import {units} from '../web/pothole-model.mjs';

const {rows}=JSON.parse(readFileSync('web/data/potholes.json'));
const starter=state(rows,new URLSearchParams());

test('Opening guesses are real April values and the two claims are tied to their CSV lines',()=>{
  assert.deepEqual(choices(rows,starter),[76,218,624]);
  const {title,pair}=comparison(rows,starter);
  assert.equal(title,'18.4× as many claims');
  assert.deepEqual(pair.map(({reported,paid,unpaid,cents,line})=>[reported,paid,unpaid,cents,line]),
    [[34,6,28,327097,29],[624,343,281,18847801,41]]);
  assert.deepEqual(pair.map(r=>r.share),[34/624,1]);
  const link=gameLink({...starter,revealed:true});
  assert.equal(link,'?road=2012-04,2013-04&measure=reported&view=reveal');
  assert.deepEqual(state(rows,new URLSearchParams(link)),{...starter,revealed:true});
});

test('Different months, all measures, shuffled ordering, ties and zero totals',()=>{
  for (const {date:a} of rows) for (const {date:b} of rows) {
    if (a===b) continue;
    for (const key of Object.keys(units)) {
      const current={a,b,key};
      const options=choices(rows,current);
      assert.equal(new Set(options).size,3);
      const {pair:[left,right]}=comparison(rows,current);
      assert.ok(options.includes(right[key]));
      assert.ok(options.every(n=>rows.some(r=>r[key]===n)));
      assert.ok([left,right].every(r=>r.share>=0 && r.share<=1));
      const max=Math.max(left[key],right[key]);
      assert.equal(Math.max(left.share,right.share),Number(max>0));
    }
  }
  const zero={a:'2010-12',b:'2014-12',key:'cents'};
  assert.equal(comparison(rows,zero).title,'An exact tie');
  assert.equal(comparison(rows,{...zero,key:'paid'}).title,'1 more paid claim');
  assert.equal(comparison(rows,{...zero,key:'reported'}).title,'16 more claims');
  assert.equal(comparison([...rows].reverse(),starter).title,'18.4× as many claims');
});

test('A new configured round works and malformed or unavailable days never score',()=>{
  assert.deepEqual(available(rows),rounds);
  const next=['2010-11','2011-10','cents'];
  assert.deepEqual(available(rows,[...rounds,next]).at(-1),next);
  assert.equal(state(rows,new URLSearchParams(),[next]).b,next[1]);
  for(const query of ['road=2012-04,2012-04','road=2012-01,2012-13',
      'road=2012-01,2012-02,2012-03','road=2012-04,2013-04&measure=constructor']) {
    const bad=state(rows,new URLSearchParams(query+'&view=reveal'));
    assert.equal(bad.invalid,true);
    assert.equal(bad.revealed,false);
    assert.equal(bad.a,starter.a);
  }
});
