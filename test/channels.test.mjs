import test from 'node:test';
import assert from 'node:assert/strict';
import {example,review} from '../tools/channels.mjs';

test('PH-COM-001 compare only a single account and surface, preserve unknown and zero',()=>{
  const p=example();
  const report=review(p);
  assert.equal(report.readOnly,true);
  assert.equal(report.warnings.length,1);
  assert.equal(report.warnings[0].gapMinutes,60);
  assert.equal(report.timeline[0].latest.interactions,0);
  assert.equal(report.timeline[0].latest.impressions,null);
  assert.equal(report.timeline[2].latest,null);
  p.posts[1].account='other';
  assert.deepEqual(review(p).warnings,[]);
});
test('PH-COM-001 use the latest snapshot, even with unordered observations',()=>{
  const p=example(), o=p.observations[0];
  p.observations.unshift({...o,views:104,observedAt:'2026-01-12T00:00Z'});
  assert.equal(review(p).timeline[0].latest.views,104);
  p.observations.push(o);
  assert.throws(()=>review(p));
});
test('PH-COM-001 reject missing offsets, invalid dates, unpublished observations and duplicates',()=>{
  for(const change of [
    p=>p.posts[0].at='2026-01-10T08:00:00',p=>p.posts[1].at='2026-02-30T08:00:00Z',
    p=>p.posts.push(p.posts[0]),p=>p.posts[0].status='scheduled',
    p=>p.observations[0].source='',p=>p.observations[0].views=-1,
    p=>p.observations[0].observedAt='2020-01-01T00:00:00Z',
    p=>p.observations[0].account='another'
  ]) {const p=example();change(p);assert.throws(()=>review(p));}
});
