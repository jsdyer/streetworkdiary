import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stats,formatted,dateLabel} from '../web/pothole-model.mjs';
test('Different annual peak months and source ties',()=>{
  const {rows}=JSON.parse(readFileSync('web/data/potholes.json'));
  assert.deepEqual(['reported','paid','cents'].map(key=>stats(rows,key,'2012').peaks[0].date),['2012-04','2012-05','2012-07']);
  const ties=[{date:'2015-01',paid:2},{date:'2015-02',paid:2}];
  assert.equal(stats(ties,'paid').peaks.length,2);
  assert.equal(formatted(9884377,'cents'),'$98,843.77');
  assert.equal(dateLabel('2013-03'),'March 2013');
});
