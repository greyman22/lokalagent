import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {ProjectMemory} from '../project-memory.mjs';
import {WorkPlans,PauseGate} from '../work-plan.mjs';
import {agentTurn} from '../agent.mjs';
import {createApp} from '../server.mjs';
const item=(title='Första momentet')=>({title,prompt:'Skapa anteckningen notes.txt i projektet.',criteria:['Anteckningen finns och innehållet har granskats.']});
async function until(fn){const deadline=Date.now()+12000;while(Date.now()<deadline){const result=await fn();if(result)return result;await new Promise(r=>setTimeout(r,25));}throw Error('Tidsgräns vid väntan på testresultat.');}

test('Projektminne isoleras, överlever omstart och ger endast bekräftade poster till modellen',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-memory-'));const a=path.join(base,'a'),b=path.join(base,'b');await mkdir(a);await mkdir(b);
 try{
  await writeFile(path.join(a,'package.json'),JSON.stringify({scripts:{test:'node --test'},devDependencies:{vite:'*'}}));
  const store=new ProjectMemory(path.join(base,'memory'));
  let saved=await store.update(a,{revision:0,kind:'preference',text:'Använd mörkt tema.'});
  saved=await store.update(a,{kind:'decision',text:'Obekräftat modellförslag.'},{model:true,runId:'example-run'});
  assert.equal((await store.view(b)).entries.length,0);
  await assert.rejects(store.update(a,{revision:0,kind:'goal',text:'Stale'}),/ändrats/);
  const context=await new ProjectMemory(path.join(base,'memory')).context(a);
  assert.equal(context.detected.vite,true);assert.equal(context.detected.scripts.test,'node --test');assert.deepEqual(context.confirmed.map(e=>e.text),['Använd mörkt tema.']);
  const candidate=saved.entries.find(e=>e.status==='candidate');assert.equal(candidate.runId,'example-run');
  await store.update(a,{revision:saved.revision,id:candidate.id,kind:candidate.kind,text:candidate.text});
  assert.equal((await store.context(a)).confirmed.length,2);
  const state={id:'memory-tool-run'};let calls=0;
  await agentTurn({root:b,projectMemory:store,state,model:'fake',prompt:'Kom ihåg användarens teknikval.',allowWrite:true,logDir:path.join(base,'logs'),request:async payload=>{
   assert.ok(!payload.messages[0].content.includes('mörkt tema'));assert.ok(payload.tools.some(t=>t.function.name==='propose_project_memory'));
   return ++calls===1?{message:{role:'assistant',content:'',tool_calls:[{function:{name:'propose_project_memory',arguments:{kind:'technology',text:'Använd vanlig JavaScript.'}}}]}}:{message:{role:'assistant',content:'Förslaget sparat som kandidat.'}};
  }});
  assert.equal((await store.view(b)).entries[0].status,'candidate');assert.equal((await store.context(b)).confirmed.length,0);
 }finally{await rm(base,{recursive:true,force:true});}
});

test('Planer återupptas aldrig automatiskt efter omstart, kräver kriterier och behåller gamla försök',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-plans-'));try{
  const store=new WorkPlans(base);let p=await store.replace('root',{revision:0,goal:'En liten app',items:[item()]});
  await assert.rejects(store.replace('root',{revision:0,goal:'Stale',items:[item()]}),/ändrats/);
  p=await store.mutate('root',p=>{p.status='running';p.items[0].status='running';p.items[0].attempts.push({runId:'attempt'});});
  const restarted=new WorkPlans(base);p=await restarted.read('root');assert.equal(p.status,'paused');assert.equal(p.items[0].status,'interrupted');assert.equal(p.items[0].attempts[0].runId,'attempt');
  assert.equal((await restarted.read('another-root')).items.length,0);
  p=await restarted.mutate('root',p=>{p.status='review';p.items[0].status='review';});
  await assert.rejects(restarted.approve('root',{revision:p.revision,id:p.items[0].id,checked:[false]}),/samtliga/);
  p=await restarted.approve('root',{revision:p.revision,id:p.items[0].id,checked:[true]});assert.equal(p.status,'completed');assert.equal(p.items[0].acceptance.source,'user');
  p=await restarted.replace('root',{revision:p.revision,goal:'Ny riktning',items:[item('Nytt')]});assert.equal(p.history.at(-1).items[0].attempts[0].runId,'attempt');
 }finally{await rm(base,{recursive:true,force:true});}
});

test('Pausgränsen väntar på fortsättning och kan avbrytas utan ett extra verktygsanrop',async()=>{
 const gate=new PauseGate(),controller=new AbortController();gate.pause();let reached=false;
 const task=gate.checkpoint(controller.signal).then(()=>{reached=true;});await new Promise(r=>setTimeout(r,15));assert.equal(reached,false);gate.resume();await task;assert.equal(reached,true);
 gate.pause();const pending=gate.checkpoint(controller.signal);controller.abort();await assert.rejects(pending);assert.equal(gate.waiters.length,0);
});

test('Riktigt API: planförslag, paus före skrivning, ändrad riktning, körlogg, granskning och nästa moment',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-plan-api-'));const root=path.join(base,'project');await mkdir(root);
 let release,entered=false,modelCalls=0,failModel=false;const blocked=new Promise(resolve=>{release=resolve;});
 const server=createApp(root,{dataDir:path.join(base,'runtime'),seedProject:{id:'test-project',name:'Test',path:root},modelRequest:async payload=>{
  if(payload.format==='json'){assert.equal(payload.tools,undefined);return {message:{role:'assistant',content:JSON.stringify({items:[item(),item('Andra momentet')]})}};}
  if(failModel)throw Error('Simulerat modellfel');
  if(++modelCalls===1){entered=true;await blocked;return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'notes.txt',content:'Verklig anteckning'}}}]}};}
  return {message:{role:'assistant',content:'Momentets arbete är utfört; granska anteckningen.'}};
 }});
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
  const html=await (await fetch(origin)).text(),token=html.match(/name="agent-token" content="([a-f0-9]+)"/)[1];
  const call=async(route,body)=>{const r=await fetch(origin+route,{method:body===undefined?'GET':'POST',headers:{'x-agent-token':token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
  assert.equal((await fetch(origin+'/api/plan')).status,403);
  await call('/api/projects/select',{id:'test-project'});
  assert.equal((await call('/api/plan/generate',{goal:'Bygg en app',model:'fake'})).status,400);
  let p=(await call('/api/plan/generate',{goal:'Bygg en app',model:'fake',revision:0})).data;assert.equal(p.items.length,2);assert.equal(modelCalls,0);
  const started=await call('/api/plan/start',{revision:p.revision,model:'fake'});assert.equal(started.status,202);
  await until(()=>entered);assert.equal((await call('/api/projects/select',{id:'test-project'})).status,409);
  await call('/api/plan/pause',{});release();
  await until(async()=>{p=(await call('/api/plan')).data;return p.status==='paused';});
  await assert.rejects(readFile(path.join(root,'notes.txt')),/ENOENT/);
  assert.equal((await call('/api/agent')).data.paused,true);
  const second=p.items[1];p=(await call('/api/plan/edit',{...item('Ändrat andra moment'),id:second.id,revision:p.revision})).data;assert.equal(p.items[1].title,'Ändrat andra moment');
  assert.equal((await call('/api/plan/start',{revision:p.revision,model:'fake'})).status,202);
  await until(async()=>{p=(await call('/api/plan')).data;return p.status==='review';});
  assert.equal(await readFile(path.join(root,'notes.txt'),'utf8'),'Verklig anteckning');
  assert.equal(p.items[1].status,'pending');assert.equal(p.items[0].attempts[0].runId,started.data.runId);
  const log=await call('/api/runs/log?id='+started.data.runId);assert.equal(log.status,200);assert.match(log.data.text,/write_file/);
  assert.equal((await call('/api/plan/start',{revision:p.revision,model:'fake'})).status,400);
  assert.equal((await call('/api/plan/approve',{id:p.items[0].id,revision:p.revision,checked:[]})).status,400);
  p=(await call('/api/plan/approve',{id:p.items[0].id,revision:p.revision,checked:[true]})).data;
  assert.equal(p.items[0].status,'completed');assert.equal((await call('/api/plan/start',{revision:p.revision,model:'fake'})).status,202);
  await until(async()=>{p=(await call('/api/plan')).data;return p.status==='review';});assert.equal(p.items[1].status,'review');
  assert.equal((await call('/api/agent')).data.runs.length,2);
  await call('/api/agent/new',{});
  assert.equal((await call('/api/agent')).data.messages.length,0);
  assert.equal((await call('/api/runs/log?id='+started.data.runId)).status,200);
  // Ett modellfel får inte passera kriterierna eller starta nästa moment.
  p=(await call('/api/plan/approve',{id:p.items[1].id,revision:p.revision,checked:[true]})).data;
  p=(await call('/api/plan',{revision:p.revision,goal:'Prova ett fel',items:[item('Felande moment'),item('Får inte startas')]})).data;
  failModel=true;assert.equal((await call('/api/plan/start',{revision:p.revision,model:'fake'})).status,202);
  await until(async()=>{p=(await call('/api/plan')).data;return p.items[0].status==='failed';});
  assert.equal(p.status,'paused');assert.equal(p.items[1].attempts.length,0);assert.match(p.items[0].error,/Simulerat modellfel/);
  failModel=false;assert.equal((await call('/api/plan/start',{revision:p.revision,model:'fake'})).status,202);
  await until(async()=>{p=(await call('/api/plan')).data;return p.items[0].status==='review';});
  assert.equal(p.items[0].attempts.length,2);assert.equal(p.items[0].attempts[0].outcome,'failed');assert.equal(p.items[1].attempts.length,0);
 }finally{release();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(base,{recursive:true,force:true});}
});
