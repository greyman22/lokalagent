import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm,readdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {VisionLibrary,imageInfo,visionModel} from '../vision.mjs';
import {VisualSelections,selectionData,selectionBridge} from '../visual-selection.mjs';
import {RegressionStore} from '../regressions.mjs';
import {LearningStore} from '../learning.mjs';
import {createApp} from '../server.mjs';
const home=fileURLToPath(new URL('../',import.meta.url));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=','base64');
const element={tag:'button',text:'Ändra färg',attributes:{id:'change','aria-label':'Ändra färg',onclick:'evil()',value:'secret'},selector:'#change',unique:true,rect:{x:10,y:20,width:100,height:30},viewport:{width:1200,height:800}};

test('Bildbibliotek validerar bilder, isolerar projekt och återanvänder analys lokalt med separata korrigeringar',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-images-'));let calls=0,inspects=0;
 try{const store=new VisionLibrary(base,{inspect:async()=>{inspects++;return {digest:'model-v1'};},request:async payload=>{calls++;assert.equal(payload.model,visionModel);assert.equal(payload.messages.at(-1).images[0],png.toString('base64'));assert.equal(payload.tools,undefined);return {message:{content:'Synlig text: HELLO. Osäker tolkning.'}};}});
  const image=await store.upload('project-a',png,{type:'image/png',name:'../test.png'});assert.equal(image.width,1);assert.equal((await store.upload('project-a',png,{type:'image/png'})).id,image.id);
  await assert.rejects(store.get('project-b',image.id),/hör inte/);await assert.rejects(store.references('project-a',[image.id]),/Analysera/);
  assert.throws(()=>imageInfo(Buffer.from('<svg/>'),'image/svg+xml'));const huge=Buffer.from(png);huge.writeUInt32BE(100000,16);assert.throws(()=>imageInfo(huge,'image/png'));
  const analysis=await store.analyze('project-a',image.id);assert.equal(analysis.fromCache,false);assert.equal(calls,1);
  await store.annotate('project-a',image.id,'Granskad text: HELLO LOKAL.');const refs=await store.references('project-a',[image.id]);assert.equal(refs[0].source,'user-reviewed');assert.match(refs[0].text,/HELLO LOKAL/);
  const restarted=new VisionLibrary(base,{inspect:()=>{throw Error('Ska inte anropas offline');},request:()=>{throw Error('Ska inte anropas offline');}});
  assert.equal((await restarted.analyze('project-a',image.id)).fromCache,true);assert.equal(inspects,1);
  await store.analyze('project-a',image.id,{force:true});assert.equal((await store.references('project-a',[image.id]))[0].source,'model-output');assert.equal(calls,2);
 }finally{await rm(base,{recursive:true,force:true});}
});

test('Elementmarkering kräver känd parent/nonce, stoppar klick och skickar begränsade DOM-data',async()=>{
 const handlers={},messages=[],parent={postMessage:m=>messages.push(m)};class Element{};const target=new Element();Object.assign(target,{tagName:'BUTTON',id:'change',parentElement:null,innerText:'Ändra färg',hasAttribute:key=>key==='id',getAttribute:()=> 'change',getBoundingClientRect:()=>element.rect});
 const context={window:{addEventListener:(name,fn)=>{handlers[name]=fn;}},parent,Element,CSS:{escape:s=>s},document:{querySelectorAll:()=>[target]},innerWidth:1200,innerHeight:800};vm.runInNewContext(selectionBridge('secret-nonce'),context);
 let stopped=0;const click={target,preventDefault:()=>{stopped++;},stopImmediatePropagation:()=>{stopped++;}};
 handlers.message({source:{},data:{type:'lokal-select-mode',nonce:'secret-nonce',active:true}});handlers.click(click);assert.equal(messages.length,0);
 handlers.message({source:parent,data:{type:'lokal-select-mode',nonce:'wrong',active:true}});handlers.click(click);assert.equal(messages.length,0);
 handlers.message({source:parent,data:{type:'lokal-select-mode',nonce:'secret-nonce',active:true}});handlers.click(click);assert.equal(stopped,2);assert.equal(messages[0].selection.selector,'button#change');assert.equal(messages[0].nonce,'secret-nonce');
 const clean=selectionData(element);assert.equal(clean.attributes.onclick,undefined);assert.equal(clean.attributes.value,undefined);assert.equal(selectionData({...element,tag:'input',text:'password'}).text,'');assert.throws(()=>selectionData({...element,rect:{x:NaN}}));
});

test('Riktigt HTTP: skyddade bildbilagor och markering går som textunderlag till kodagent, utan bildbytes i loggen',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-visual-api-'));const root=path.join(base,'project');await mkdir(root);let sawReference=false,visionCalls=0;
 const server=createApp(root,{dataDir:path.join(base,'data'),seedProject:{id:'visual-project',name:'Visual',path:root},visionInspect:async()=>({digest:'test-model-v1'}),visionRequest:async()=>{visionCalls++;return {message:{content:'Synlig bildtext HELLO IMAGE 123'}};},modelRequest:async payload=>{const text=JSON.stringify(payload.messages);sawReference=text.includes('HELLO IMAGE 123')&&text.includes('Ändra färg');assert.ok(!text.includes(png.toString('base64')));return {message:{role:'assistant',content:'Jag har läst bildanalysen och markeringen.'}};}});
 try{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const html=await(await fetch(origin)).text(),token=html.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers={'x-agent-token':token,'Content-Type':'application/json'};
  const post=async(route,body)=>{const r=await fetch(origin+route,{method:'POST',headers,body:JSON.stringify(body)});return {status:r.status,data:await r.json()};};
  const selected=(await post('/api/projects/select',{id:'visual-project'})).data;
  assert.equal((await post('/api/learning/status',{kind:'knowledge',id:'relative-paths',status:'verified'})).status,400);
  assert.equal((await fetch(origin+'/api/images')).status,403);
  assert.equal((await fetch(origin+'/api/images/upload',{method:'POST',headers:{'x-agent-token':token,'x-project-id':'wrong','Content-Type':'image/png'},body:png})).status,400);
  const uploaded=await fetch(origin+'/api/images/upload',{method:'POST',headers:{'x-agent-token':token,'x-project-id':'visual-project','Content-Type':'image/png'},body:png});assert.equal(uploaded.status,201);const image=await uploaded.json();
  assert.equal((await post('/api/images/analyze',{projectId:'visual-project',id:image.id})).status,200);assert.equal((await post('/api/images/analyze',{projectId:'visual-project',id:image.id})).data.fromCache,true);assert.equal(visionCalls,1);
  assert.equal((await post('/api/preview/selection',{projectId:'visual-project',nonce:'wrong',selection:element})).status,400);
  const selection=(await post('/api/preview/selection',{projectId:'visual-project',nonce:selected.previewNonce,selection:element})).data;
  assert.equal((await post('/api/agent',{model:'fake',prompt:'Beskriv bilden och markeringen',attachments:[image.id],selectionId:selection.id})).status,202);
  let state;const deadline=Date.now()+8000;do{state=await(await fetch(origin+'/api/agent',{headers})).json();if(!state.running)break;await new Promise(r=>setTimeout(r,20));}while(Date.now()<deadline);
  assert.equal(state.running,false);assert.equal(state.outcome,'completed');assert.equal(sawReference,true);assert.equal(state.messages[0].attachments[0].id,image.id);assert.equal(state.messages[0].selection.tag,'button');
  const log=await readFile(state.log,'utf8');assert.ok(!log.includes(png.toString('base64')));assert.ok(!log.includes('HELLO IMAGE 123'));assert.match(log,/visual-context/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(base,{recursive:true,force:true});}
});

test('Regressioner kräver verkligt testbevis, upptäcker föråldrat bevis och skiljer återfall från effektpåstående',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-regression-'));try{
  const learning=new LearningStore(path.join(base,'learning')),store=new RegressionStore(path.join(base,'proofs'),home);const k=await learning.upsert('knowledge',{title:'Headers-regel',text:'Headers ska sättas före kroppen.',status:'candidate'},'failure-run');
  await assert.rejects(store.requireProof('knowledge',k.id),/Koppla/);
  const link=await store.link({kind:'knowledge',knowledgeId:k.id,regressionId:'http-preview',reproduction:'Öppna en befintlig HTML-fil i preview.',expected:'Ett svar och servern lever vidare.',observed:'ERR_HTTP_HEADERS_SENT kraschar servern.',matchText:'ERR_HTTP_HEADERS_SENT',coverageConfirmed:true},learning);
  await store.observe({id:'before-1',prompt:'Öppna preview',knowledgeUsed:[],error:'ERR_HTTP_HEADERS_SENT',outcome:'failed'},[],'project');
  await assert.rejects(store.requireProof('knowledge',k.id),/Kör/);
  const result=await store.run('http-preview');assert.equal(result.status,'passed');assert.ok(result.passed>0);await store.requireProof('knowledge',k.id);
  await store.observe({id:'after-1',prompt:'Öppna preview',knowledgeUsed:[k.id],outcome:'completed'},[],'project');await store.observe({id:'after-1',knowledgeUsed:[k.id],outcome:'completed'});
  let info=await store.view();const saved=info.links.find(l=>l.id===link.id);assert.equal(saved.metrics.before.recurrences,1);assert.equal(saved.metrics.after.uses,1);assert.equal(saved.effectiveness,'insufficient-data');
  assert.equal(saved.comparable.before.uses,1);assert.equal(saved.comparable.after.uses,1);
  await store.observe({id:'different-task',prompt:'Helt annan fråga',knowledgeUsed:[k.id],outcome:'completed'},[],'project');
  info=await store.view();assert.equal(info.links[0].metrics.after.uses,2);assert.equal(info.links[0].comparable.after.uses,1);
  await assert.rejects(store.run('../../evil'),/registrerat/);
  // Ändrad testkod gör ett tidigare grönt resultat otillräckligt.
  const copy=path.join(base,'source');await mkdir(path.join(copy,'test'),{recursive:true});for(const f of ['test/http-preview.test.mjs','server.mjs','preview-diagnostics.mjs'])await writeFile(path.join(copy,f),await readFile(path.join(home,f)));
  const stale=new RegressionStore(path.join(base,'proofs'),copy);await writeFile(path.join(copy,'server.mjs'),'ändrad kod');await assert.rejects(stale.requireProof('knowledge',k.id),/aktuellt/);
  assert.equal((await stale.view()).links[0].proof.status,'stale');
 }finally{await rm(base,{recursive:true,force:true});}
});
