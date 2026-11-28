import {requiredBrowserChecks} from '../scenario-contract.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {LearningStore} from '../learning.mjs';
import {agentTurn} from '../agent.mjs';
import {fetchPage,publicAddress} from '../web-fetch.mjs';
import {validateSite} from '../site-validation.mjs';
import {runBuildScenario} from '../scenario-job.mjs';
import {ProjectStore} from '../projects.mjs';
import {createApp} from '../server.mjs';
import {client} from './http-helper.mjs';

test('Kunskap dedupliceras, kandidater används först efter granskning och brister sparas',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-learning-'));try{const store=new LearningStore(dir);
 const item={title:'Testregel',text:'Använd vanlig text',tags:['test'],status:'candidate'};const one=await store.upsert('knowledge',item,'run1');await store.upsert('knowledge',item,'run2');assert.ok(!(await store.context('Testregel')).some(k=>k.id===one.id));await store.setStatus('knowledge',one.id,'verified');assert.ok((await store.context('Testregel')).some(k=>k.id===one.id));
 const observation=await store.observe({id:'failure',error:'Modellfel',trace:[{name:'read_file',status:'FAIL',error:'Fel sökväg'}],steps:[]},{review:async()=>({message:{content:JSON.stringify({recipes:[{title:'En liten funktion',text:'Återanvänd efter test',snippet:'const greeting = "Hej";'}],issues:[{title:'För stor kontext',text:'Undersök mindre kontext.'}]})}})});
 assert.ok(observation.issues>=2);const data=await new LearningStore(dir).all();assert.equal(data.knowledge.find(k=>k.id===one.id).occurrences,2);assert.equal(data.recipes[0].status,'candidate');assert.equal(data.issues.find(i=>i.title==='För stor kontext').source,'Modellförslag – ej verifierat');
 const root=path.join(dir,'project');await mkdir(root);let gotContext=false;await agentTurn({root,prompt:'Testregel',model:'fake',state:{},learning:store,logDir:path.join(dir,'logs'),request:async payload=>{gotContext=payload.messages[0].content.includes('Använd vanlig text');return {message:{role:'assistant',content:'Svar'}};}});assert.equal(gotContext,true);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Webbverktyget avvisar interna adresser och privata redirects, läser publik HTML',async()=>{
 for(const addr of ['127.0.0.1','10.1.2.3','192.168.1.4','169.254.169.254','::1','fc00::1','::ffff:127.0.0.1'])assert.equal(publicAddress(addr),false);
 assert.equal(publicAddress('93.184.216.34'),true);
 await assert.rejects(fetchPage('http://localhost',{lookup:async()=>[{address:'127.0.0.1'}],fetchImpl:()=>{throw Error('Ska inte nås');}}),/publika/);
 await assert.rejects(fetchPage('https://example.com',{lookup:async()=>[{address:'93.184.216.34'}],fetchImpl:async()=>new Response('',{status:302,headers:{location:'http://127.0.0.1/'}})}),/oskyddad/);
 const page=await fetchPage('https://example.com',{lookup:async()=>[{address:'93.184.216.34'}],fetchImpl:async()=>new Response('<title>Prov</title><script>evil()</script><h1>Hej världen</h1>',{headers:{'content-type':'text/html'}})});assert.equal(page.title,'Prov');assert.ok(!page.text.includes('evil'));assert.match(page.text,/Hej världen/);
 await assert.rejects(fetchPage('https://example.com',{lookup:async()=>[{address:'93.184.216.34'}],fetchImpl:async()=>new Response('x'.repeat(1024*1024+1),{headers:{'content-type':'text/plain'}})}),/1 MB/);
});

test('Byggjobb skapar isolerat resultat, tar emot två viewport-rapporter och sparar mönster',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-scenario-'));const root=path.join(base,'project');await mkdir(root);const dataDir=path.join(base,'runtime');const projects=new ProjectStore(dataDir,{id:'base',name:'Base',path:root});const learning=new LearningStore(path.join(base,'learning'));const state={id:'scenario-test',running:true,steps:[],turns:[]};const controller=new AbortController();let rounds=0;
 const request=async()=>{if(++rounds===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'index.html',content:'<html><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="style.css"></head><body><h1>Prov</h1><script src="app.js"></script></body></html>'}}},{function:{name:'write_file',arguments:{path:'style.css',content:'body{margin:0}'}}},{function:{name:'write_file',arguments:{path:'app.js',content:'console.log("Prov");'}}}]}};return {message:{role:'assistant',content:'Filer skrivna'}};};
 const interval=setInterval(()=>{if(state.awaitingBrowser&&state.resolveBrowser)state.resolveBrowser(requiredBrowserChecks.map(name=>({name,status:'PASS'})));},5);
 try{await runBuildScenario({projectRoot:root,model:'fake',state,projects,previewToken:'test',dataDir,learning,request,signal:controller.signal});assert.equal(state.outcome,'completed');assert.equal(state.browserChecks.length,16);assert.ok(state.browserChecks[0].name.startsWith('900px'));assert.ok(state.browserChecks[8].name.startsWith('390px'));assert.notEqual(state.root,root);assert.ok((await validateSite(state.root)).passed);assert.equal((await learning.all()).recipes.at(-1).status,'verified');assert.equal(JSON.parse(await readFile(state.file,'utf8')).running,false);assert.equal((await projects.load()).projects.length,2);
 }finally{clearInterval(interval);await rm(base,{recursive:true,force:true});}
});

test('Högerspaltens logg-API är projektbundet och kunskapsstatus valideras',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-new-api-'));const root=path.join(base,'project');await mkdir(root);const server=createApp(base,{dataDir:path.join(base,'data'),seedProject:{id:'p',name:'P',path:root}});const request=client(server);
 try{const html=(await request('/')).text;assert.match(html,/id="log-tab"/);assert.ok(html.indexOf('id="files"')>html.indexOf('id="code-view"'));const token=html.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers={'x-agent-token':token};assert.equal((await request('/api/learning')).status,403);const data=(await request('/api/learning',{headers})).data();assert.ok(data.knowledge.some(k=>k.id==='preview-dialogs'));assert.equal((await request('/api/learning/status',{headers,body:{kind:'knowledge',id:'preview-dialogs',status:'bad'}})).status,400);assert.equal((await request('/api/runs/log?id=../../secret',{headers})).status,400);
 }finally{server.close();await rm(base,{recursive:true,force:true});}
});

test('Scenariots browserharness provar sökning, filter, tema och formulär',async()=>{
 const {scenarioHarness}=await import('../scenario-contract.mjs');const vm=await import('node:vm');
 const cards=['web','design','web','design'].map(category=>({hidden:false,dataset:{category}}));const root={dataset:{theme:'light'},scrollWidth:900};const search={value:''};const category={value:'all',options:[{value:'all'},{value:'web'},{value:'design'}]};
 const update=()=>{for(const card of cards)card.hidden=!!search.value||(category.value!=='all'&&card.dataset.category!==category.value);};search.dispatchEvent=update;category.dispatchEvent=update;
 const status={textContent:''};const elements={search,category,'theme-toggle':{click(){root.dataset.theme=root.dataset.theme==='light'?'dark':'light';}},name:{},email:{},message:{},'form-status':status,'contact-form':{dispatchEvent(){status.textContent='Tack för ditt meddelande';}}};
 const report=new Promise(resolve=>{vm.runInNewContext(scenarioHarness('test-nonce'),{window:{addEventListener(){}},document:{readyState:'complete',documentElement:root,getElementById:id=>elements[id],querySelectorAll:()=>cards},getComputedStyle:card=>({display:card.hidden?'none':'block',visibility:'visible'}),innerWidth:900,Event,queueMicrotask,setTimeout:fn=>queueMicrotask(fn),parent:{postMessage:resolve}});});
 const result=await report;assert.equal(result.nonce,'test-nonce');assert.equal(result.checks.length,8);assert.ok(result.checks.every(check=>check.status==='PASS'));
});

test('Byggjobbets API serverar nonce-bunden browserharness och sparar rapporten',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-browser-job-'));const root=path.join(base,'project');await mkdir(root);let server;
 try{server=createApp(base,{dataDir:path.join(base,'data'),seedProject:{id:'p',name:'P',path:root},modelRequest:async payload=>payload.messages.at(-1).role==='user'?{message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'index.html',content:'<html><head><meta name="viewport" content="width=device-width"></head><body><h1>Test</h1></body></html>'}}}]}}:{message:{role:'assistant',content:'Byggt'}}});const request=client(server);const token=(await request('/')).text.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers={'x-agent-token':token};await request('/api/projects/select',{headers,body:{id:'p'}});assert.equal((await request('/api/scenario',{headers,body:{model:'qwen3:8b'}})).status,202);
 let lastNonce='',reports=0,finished;
 for(let i=0;i<300;i++){const state=(await request('/api/scenario',{headers})).data();if(state.awaitingBrowser&&state.browserNonce!==lastNonce){lastNonce=state.browserNonce;const page=await request(state.previewBase+'index.html?scenario='+state.browserNonce);assert.match(page.text,/__agent_scenario.js/);const script=await request(state.previewBase+'__agent_scenario.js');assert.match(script.text,/lokal-agent-scenario/);assert.ok(script.text.includes(state.browserNonce));assert.equal((await request('/api/scenario/report',{headers,body:{id:state.id,nonce:'wrong',checks:[]}})).status,400);await request('/api/scenario/report',{headers,body:{id:state.id,nonce:state.browserNonce,checks:requiredBrowserChecks.map(name=>({name,status:'PASS'}))}});reports++;}if(!state.running){finished=state;break;}await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(reports,2);assert.equal(finished.outcome,'completed');assert.equal(finished.browserChecks.length,16);assert.equal(JSON.parse(await readFile(finished.file,'utf8')).running,false);
 }finally{server?.close();await rm(base,{recursive:true,force:true});}
});


