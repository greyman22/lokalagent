import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {runSequence} from '../test-sequence.mjs';
for(const failNetwork of [false,true]) test('Testsekvens loggar och fortsätter, nätverksfel='+failNetwork,async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'agent-sequence-'));
 const state={};const root=path.join(dir,'work');
 const call=async(route,body,extra)=>{
  if(extra) return {status:403,data:{error:'blocked'}};
  if(route==='/api/files') return {status:200,data:{root,entries:[],truncated:false}};
  if(route==='/api/write-test') return {status:200,data:{file:'fixture.txt'}};
  if(route.startsWith('/api/read')) return route==='/api/read?path=fixture.txt'?{status:200,data:{text:'Lokal Agent: skrivtest lyckades.\n'}}:{status:400,data:{error:'blocked'}};
  if(route==='/api/fetch') {if(failNetwork) throw Error('Simulerat nätverksfel');return {status:200,data:{status:200,text:body.url.includes('github')?'\u007b"full_name":"nodejs/node"}':'Example',contentType:'text/plain'}};}
  if(route==='/api/models') return {status:200,data:{models:['test-model']}};
  if(route==='/api/chat') {assert.match(body.prompt,/skrivtest lyckades/);return {status:200,data:{model:body.model,text:'Lokal Agent: skrivtest lyckades.'}};}
  throw Error('Oväntad route '+route);
 };
 try {
 await runSequence({call,root,logDir:dir,state});
 assert.equal(state.running,false);assert.equal(state.steps.length,11);
 assert.deepEqual(state.summary,failNetwork?{pass:9,fail:2,skip:0}:{pass:11,fail:0,skip:0});
 const records=(await readFile(state.log,'utf8')).trim().split('\n').map(s=>JSON.parse(s));
 assert.equal(records[0].event,'start');assert.equal(records.at(-1).event,'complete');assert.equal(records.filter(r=>r.event==='step-result').length,11);
 assert.equal(records.at(-2).status,'PASS');
 } finally {await rm(dir,{recursive:true,force:true});}
});

test('Utökad testsekvens testar agentverktyg och separat följdfråga',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'agent-dev-sequence-'));const state={};let turn=0,memory='';
 const call=async(route,body,extra)=>{
  if(extra)return {status:403,data:{}};
  if(route==='/api/files')return {status:200,data:{root:dir,entries:[]}};
  if(route==='/api/write-test')return {status:200,data:{file:'fixture.txt'}};
  if(route.startsWith('/api/read'))return route==='/api/read?path=fixture.txt'?{status:200,data:{text:'Lokal Agent: skrivtest lyckades.\n'}}:{status:400,data:{}};
  if(route==='/api/fetch')return {status:200,data:{status:200,text:body.url.includes('github')?'\u007b"full_name":"nodejs/node"}':'Example'}};
  if(route==='/api/models')return {status:200,data:{models:['fake']}};
  if(route==='/api/chat')return {status:200,data:{text:'Lokal Agent: skrivtest lyckades.'}};
  if(route==='/api/tools')return {status:200,data:body.name==='project_info'?{root:dir,files:[],manifests:[]}:body.name==='search_files'?{matches:[{path:'fixture.txt'}]}:body.name==='read_file'?{text:'1: Lokal Agent: skrivtest lyckades.'}:{available:false,message:'Ej Git'}};
  if(route==='/api/agent/new')return {status:200,data:{}};
  if(route==='/api/agent'){turn++;if(turn===1)memory=body.prompt.match(/MINNE-[a-f0-9]+/)[0];assert.equal(body.session,'test');return {status:202,data:{}};}
  if(route==='/api/agent?session=test')return {status:200,data:{running:false,text:turn===1?'Lokal Agent: skrivtest lyckades.':memory,trace:[{name:'read_file',status:'PASS',arguments:{path:'fixture.txt'}}],messages:[{},{}]}};
  throw Error(route);
 };
 try{await runSequence({call,root:dir,logDir:dir,state,development:true});assert.deepEqual(state.summary,{pass:15,fail:0,skip:1});assert.equal(state.steps.length,16);assert.equal(turn,2);}
 finally{await rm(dir,{recursive:true,force:true});}
});


