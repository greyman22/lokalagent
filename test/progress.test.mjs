import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createApp} from '../server.mjs';
import {hash} from '../workspace-files.mjs';
import {workSummary,durationText} from '../web/progress-view.js';
import {client} from './http-helper.mjs';
test('Live-steg, avslut, fel och stopp behålls efter nya frågor och serveromstart',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-progress-'));const root=path.join(base,'project');await mkdir(root);const dataDir=path.join(base,'data');const seed={id:'p',name:'Projekt',path:root};
 let release,entered;const waiting=new Promise(resolve=>entered=resolve);let enteredStop;const stopping=new Promise(resolve=>enteredStop=resolve);
 const server=createApp(base,{dataDir,seedProject:seed,modelRequest:async(payload,signal)=>{
  const text=payload.messages.at(-1).content;
  if(text==='fail')throw Error('Modellfel i provet');
  if(text==='stop'){enteredStop();return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Stoppat')),{once:true}));}
  await new Promise(resolve=>{release=resolve;entered();});return {message:{role:'assistant',content:'Klart svar'}};
 }});
 let otherServer;
 try{const request=client(server);const token=(await request('/')).text.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers={'x-agent-token':token};
 const selected=(await request('/api/projects/select',{headers,body:{id:'p'}})).data();
 const get=async()=> (await request('/api/agent',{headers})).data();
 const waitDone=async()=>{for(let i=0;i<100;i++){const d=await get();if(!d.running)return d;await new Promise(resolve=>setTimeout(resolve,10));}throw Error('Körningen avslutades inte');};
 await request('/api/agent',{headers,body:{prompt:'hello',model:'qwen3:8b'}});await waiting;
 const pending=await get();assert.equal(pending.running,true);assert.equal(pending.steps[0].status,'done');assert.equal(pending.steps.at(-1).kind,'model');assert.equal(pending.steps.at(-1).status,'running');
 release();const done=await waitDone();assert.equal(done.outcome,'completed');assert.equal(done.runs.length,1);assert.ok(done.steps.every(step=>step.status==='done'));assert.equal(done.messages[1].runId,done.id);
 await request('/api/agent',{headers,body:{prompt:'fail',model:'qwen3:8b'}});const failed=await waitDone();assert.equal(failed.outcome,'failed');assert.equal(failed.runs.length,2);assert.equal(failed.steps.find(step=>step.kind==='model').status,'failed');assert.deepEqual(failed.runs[0].steps,done.steps);
 await request('/api/agent',{headers,body:{prompt:'stop',model:'qwen3:8b'}});await stopping;await request('/api/agent/stop',{headers,body:{}});const stopped=await waitDone();assert.equal(stopped.outcome,'stopped');assert.equal(stopped.runs.length,3);
 const disk=JSON.parse(await readFile(path.join(dataDir,'conversations',hash(selected.project.path)+'.json'),'utf8'));assert.equal(disk.runs.length,3);assert.deepEqual(disk.runs[0].steps,done.steps);
 otherServer=createApp(base,{dataDir,seedProject:seed});const request2=client(otherServer);const token2=(await request2('/')).text.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers2={'x-agent-token':token2};await request2('/api/projects/select',{headers:headers2,body:{id:'p'}});const restored=(await request2('/api/agent',{headers:headers2})).data();assert.equal(restored.running,false);assert.equal(restored.runs.length,3);assert.deepEqual(restored.runs[0].steps,done.steps);
 }finally{server.close();otherServer?.close();await rm(base,{recursive:true,force:true});}
});
test('Status skiljer på pågående, klart, fel och stopp med tydlig tidsåtgång',()=>{
 assert.equal(workSummary({running:true,startedAt:'2026-01-01T00:00:00Z'},Date.parse('2026-01-01T00:01:05Z')).label,'Arbetar med din fråga · 1 min 5 s');
 assert.equal(workSummary({outcome:'completed',durationMs:5100,changedFiles:['a','a','b']}).label,'Klart · 5 s · 2 filer sparade');
 assert.equal(workSummary({outcome:'failed'}).title,'Kunde inte slutföra frågan');assert.equal(workSummary({outcome:'stopped'}).title,'Stoppat');assert.equal(durationText(900),'0 s');
});
