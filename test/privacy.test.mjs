import test from 'node:test';
import assert from 'node:assert/strict';
import {hasSensitiveLiteral,assertRedactedTemplate,PRIVACY_MESSAGE} from '../site/lib/privacy.mjs';
import {registerActions as peer} from '../site/bridge/bridge-actions.js';
import {registerActions as own} from '../site/site-actions.js';
import {Desk,sends} from '../site/desk/desk.mjs';
import {review} from '../site/lib/rules.mjs';
import {samples} from '../site/lib/samples.mjs';
const sensitive=[
  'person@example.com','person&#64;example.com','person%40example.com','Phone: +91 98765 12345',
  'Mobile: 98765 12345','api_key: abc123xyz','password=secret123',
  'https://example.com/?access_token=demo123','https://example.com/?subscriberid=abc123',
  'sk-abcdefghijklmnopqrst123456','github_pat_abcdefghijklmnopqrstuvwxyz123456',
];
test('known literal identifiers and secrets rejected before model or peer returns data',()=>{
  const actions=[];peer({register:x=>actions.push(x)});own({register:x=>actions.push(x)});
  for(const value of sensitive){
    const d={subject:'Update',content:'<p>'+value+'</p>'};
    assert.equal(hasSensitiveLiteral(d),true,value);
    for(const fn of actions.filter(x=>x.name==='check_email_draft')) assert.throws(()=>fn.execute(d),e=>e.message===PRIVACY_MESSAGE&&!e.message.includes(value));
    assert.doesNotThrow(()=>review(d)); // purely local offline evaluator retains functionality
  }
});
test('all existing synthetic sample templates and common merge syntax remain usable',()=>{
  for(const d of [...Object.values(samples),...sends.map(s=>s.draft)]) assert.equal(assertRedactedTemplate(d),d);
});
test('planner refuses a sensitive revision without changing current draft or issuing peer request',async()=>{
  Desk.show=()=>{};Desk.allowed=true;const s=sends[0],before=structuredClone(s.draft);let calls=0;
  Desk.engine={resolveRemote:async()=>{calls++;throw Error('unexpected')}};
  assert.equal(Desk.revise(s.id,{subject:'Update',content:'person@example.com'}).ok,false);
  assert.deepEqual(s.draft,before);assert.equal(calls,0);
  s.draft={subject:'person@example.com',content:'test'};s.answer=review(before);s.locked=true;
  assert.equal((await Desk.check(s.id)).ok,false);assert.equal(s.locked,false);assert.equal(s.answer,null);assert.equal(calls,0);
  s.draft=before;
});
