import test from 'node:test';
import assert from 'node:assert/strict';
import {Desk,sends} from '../site/desk/desk.mjs';
import {review} from '../site/lib/rules.mjs';
import {registerActions} from '../site/desk/site-actions.js';

test('planner action permits only clear checks and permits unlock', () => {
  Desk.show=()=>{};
  const actions=[]; registerActions({register:a=>actions.push(a)});
  const lock=actions.find(a=>a.name==='lock_send').execute;
  for(const s of sends){s.answer=review(s.draft);s.locked=false;s.busy=false;s.error=''}
  assert.equal(lock({id:sends[0].id}).locked,true);
  assert.equal(lock({id:sends[0].id}).locked,false);
  assert.equal(lock({id:sends[1].id}).ok,false);
  assert.equal(lock({id:sends[2].id}).ok,false);
  const s=sends[0];
  for(const invalid of [{busy:true},{error:'failed'},{answer:null},{answer:{decision:'CHECKS PASSED',issues:[{reason:'bad'}]}},{answer:{decision:'UNKNOWN',issues:[]}}]){
    Object.assign(s,{answer:review(s.draft),error:'',busy:false,locked:false},invalid);
    assert.equal(lock({id:s.id}).ok,false);
  }
});
test('failed recheck clears an old pass and lock; malformed remote receipt fails closed',async()=>{
  Desk.show=()=>{};Desk.allowed=true;
  const s=sends[0];
  const execute = result=>async()=>[{status:'succeeded',result}];
  const fake=fn=>({top:{manifest:{},base:'test'},resolveRemote:async()=>({base:'test',network:{name:'test'}}),actions:{catalog:()=>[{name:'check_email_draft',ref:'check'}],prepare:x=>x,execute:fn}});
  for(const fn of [async()=>{throw new Error('network down')},execute({decision:'CHECKS PASSED',issues:[{reason:'still broken'}]}),execute({decision:'UNKNOWN',issues:[]})]){
    Object.assign(s,{answer:review(s.draft),locked:true,busy:false,error:''});Desk.engine=fake(fn);
    assert.equal((await Desk.check(s.id)).ok,false);
    assert.equal(s.answer,null); assert.equal(s.locked,false); assert.equal(Desk.lock(s.id).ok,false);
  }
  Desk.engine=fake(execute(review(s.draft)));
  assert.equal((await Desk.check(s.id)).decision,'CHECKS PASSED');assert.equal(Desk.lock(s.id).locked,true);
  Desk.engine=fake(execute(review(sends[1].draft)));
  assert.equal((await Desk.check(s.id)).decision,'HOLD');assert.equal(s.locked,false);assert.equal(Desk.lock(s.id).ok,false);
});
