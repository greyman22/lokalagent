import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {loadSecrets} from '../config.mjs';
import {FirecrawlClient} from '../firecrawl.mjs';
import {SourceLibrary} from '../sources.mjs';
import {createTools} from '../tools.mjs';
import {agentTurn} from '../agent.mjs';
import {hash} from '../workspace-files.mjs';
import {LearningStore} from '../learning.mjs';

test('.env läses utan att konfiguration eller fel exponerar nyckeln',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-env-'));try{await writeFile(path.join(dir,'.env'),'FIRECRAWL_API_KEY="fc-fake-test"\nOTHER_SECRET=ignore');const env={};const status=await loadSecrets(dir,env);assert.deepEqual(status,{firecrawlConfigured:true});assert.equal(env.FIRECRAWL_API_KEY,'fc-fake-test');assert.equal(env.OTHER_SECRET,undefined);assert.ok(!JSON.stringify(status).includes('fc-fake'));await assert.rejects(createTools(dir).execute('read_file',{path:'.env'}));
 const client=new FirecrawlClient({key:env.FIRECRAWL_API_KEY,fetchImpl:async()=>new Response('fc-fake-test echoed by server',{status:401})});await assert.rejects(client.search('test'),error=>!error.message.includes('fc-fake-test')&&error.message.includes('401'));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('Firecrawl v2 använder rätt payload och returnerar endast användbar siddata',async()=>{
 const requests=[];const client=new FirecrawlClient({key:'fc-test',lookup:async()=>[{address:'93.184.216.34'}],fetchImpl:async(url,options)=>{requests.push({url,options});return new Response(JSON.stringify(url.endsWith('/search')?{success:true,data:{web:[{url:'https://example.com/api',title:'API',description:'Reference'}]}}:{success:true,data:{markdown:'# API\nExample',metadata:{title:'Reference',sourceURL:'https://example.com/api',statusCode:200},links:['https://example.com/more']}}),{headers:{'Content-Type':'application/json'}});}});
 assert.equal((await client.search('API reference'))[0].title,'API');const page=await client.scrape('https://example.com/api');assert.equal(page.provider,'firecrawl');assert.match(page.text,/# API/);assert.equal(requests[0].options.headers.Authorization,'Bearer fc-test');assert.deepEqual(JSON.parse(requests[1].options.body).formats,['markdown','links']);assert.ok(!JSON.stringify(page).includes('fc-test'));await assert.rejects(client.scrape('http://127.0.0.1/'));
});
test('Dokumentation sparas selektivt, återanvänds, föråldras, versionshanteras och fungerar offline',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-sources-'));let now=Date.parse('2026-01-01T00:00:00Z'),calls=0,fail=false;
 const client={configured:()=>true,search:async()=>{calls++;return [{url:'https://example.com/ref',title:'DOM reference'}];},scrape:async url=>{calls++;if(fail)throw Error('Nätverk saknas');return {url,title:'DOM reference',text:'# DOM API\nVersion '+calls,fetchedAt:new Date(now).toISOString(),provider:'firecrawl'};}};
 try{const library=new SourceLibrary(dir,{client,clock:()=>now});await library.read('https://example.com/temp');assert.equal((await library.list()).length,0);await assert.rejects(library.read('https://example.com/doc',{purpose:'documentation'}));assert.equal(calls,1);
 const first=await library.read('https://example.com/ref',{purpose:'documentation',category:'app-development',reason:'API för att bygga och testa formulär',freshDays:2,version:'v1'});assert.equal(first.fromCache,false);assert.equal(first.saved,true);assert.equal(calls,2);const reused=await library.read('https://example.com/ref');assert.equal(reused.fromCache,true);assert.equal(calls,2);assert.ok(!('keywords' in reused));assert.equal((await library.search('DOM API'))[0].id,first.id);
 now+=3*86400000;fail=true;const stale=await library.read('https://example.com/ref');assert.equal(stale.stale,true);assert.match(stale.refreshError,/Nätverk/);await library.setOffline(true);const before=calls;await library.read('https://example.com/ref',{forceRefresh:true});await assert.rejects(library.read('https://example.com/unknown'),/Offline/);const results=await library.searchWeb('DOM');assert.equal(results.offline,true);assert.equal(calls,before);
 await library.setOffline(false);fail=false;await library.read('https://example.com/ref',{forceRefresh:true});assert.equal((await library.list())[0].previousVersions,1);const restored=new SourceLibrary(dir,{client,clock:()=>now});await restored.setOffline(true);assert.match((await restored.get(first.id)).text,/Version/);assert.equal((await restored.context('DOM API')).length,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('Sökcache minskar Firecrawl-anrop och är tillgänglig utan internet',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-search-'));let calls=0;const library=new SourceLibrary(dir,{client:{configured:()=>true,search:async()=>{calls++;return [{url:'https://example.com',title:'API'}];}}});try{await library.searchWeb('test API');await library.searchWeb('test API');assert.equal(calls,1);await library.setOffline(true);assert.equal((await library.searchWeb('test API',{forceRefresh:true})).results.length,1);assert.equal(calls,1);}finally{await rm(dir,{recursive:true,force:true});}
});
test('Små kodändringar kräver hash och en unik träff, och tar backup',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-replace-'));try{await writeFile(path.join(dir,'app.js'),'const greeting="Hej";');const t=createTools(dir,{allowWrite:true,backupDir:path.join(dir,'backups')});const result=await t.execute('replace_in_file',{path:'app.js',oldText:'"Hej"',newText:'"Hello"',expectedHash:hash('const greeting="Hej";')});assert.match(await readFile(path.join(dir,'app.js'),'utf8'),/Hello/);assert.match(await readFile(result.backup,'utf8'),/Hej/);await assert.rejects(t.execute('replace_in_file',{path:'app.js',oldText:'missing',newText:'x',expectedHash:result.hash}));await assert.rejects(t.execute('replace_in_file',{path:'app.js',oldText:'Hello',newText:'x',expectedHash:'stale'}));}finally{await rm(dir,{recursive:true,force:true});}
});
test('Kompakt kunskapsurval tar inte med irrelevant recept och liten modellkontext används',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-budget-'));try{const learning=new LearningStore(path.join(dir,'learning'));await learning.upsert('recipes',{title:'Robotarm',text:'Servomotorer och grepp',snippet:'x'.repeat(9000),tags:['robotarm'],status:'verified'});assert.ok(!(await learning.context('Bygg en enkel HTML-sajt')).some(item=>item.title==='Robotarm'));const state={};await agentTurn({root:dir,model:'fake',prompt:'Hej',state,learning,logDir:path.join(dir,'logs'),request:async payload=>{assert.equal(payload.options.num_ctx,8192);assert.equal(payload.options.num_predict,3072);return {message:{role:'assistant',content:'Hej'},eval_count:10,eval_duration:1000000000};}});assert.equal(state.modelMetrics[0].outputTokensPerSecond,10);}finally{await rm(dir,{recursive:true,force:true});}
});

test('Agentens webbverktyg använder källbiblioteket och gör inga anrop offline',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-agent-offline-'));let calls=0;
 const sources=new SourceLibrary(path.join(dir,'sources'),{client:{configured:()=>true,scrape:async()=>{calls++;throw Error('Nätverk ska inte användas');},search:async()=>{calls++;return [];}}});
 try{const saved=await sources.save({url:'https://example.com/docs',title:'Offline DOM',text:'Offline documentation',fetchedAt:new Date().toISOString()},{reason:'Lokal dokumentation för utveckling'});await sources.setOffline(true);let round=0;const state={};await agentTurn({root:dir,model:'fake',prompt:'Läs dokumentationen',state,sources,logDir:path.join(dir,'logs'),request:async payload=>{if(++round===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'read_web',arguments:{url:'https://example.com/docs'}}},{function:{name:'search_web',arguments:{query:'Offline DOM'}}},{function:{name:'fetch_web',arguments:{url:'https://example.com/docs'}}}]}};assert.match(payload.messages.at(-1).content,/Offline documentation/);return {message:{role:'assistant',content:'Läst lokal dokumentation.'}};}});assert.equal(calls,0);assert.equal(state.trace.filter(t=>t.status==='PASS').length,3);assert.ok(saved.id);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Sajtuppgift får inte avslutas med blockerad prompt utan ett verkligt rättningsförsök',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-preview-gate-'));let round=0;const state={};
 try{await agentTurn({root:dir,model:'fake',prompt:'Skapa en sajt',state,allowWrite:true,requireWrite:false,logDir:path.join(dir,'logs'),request:async payload=>{round++;
 if(round===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'index.html',content:'<meta name="viewport" content="width=device-width"><script src="app.js"></script>'}}},{function:{name:'write_file',arguments:{path:'app.js',content:'const greeting=prompt("Hej");'}}}]}};
 if(round===2)return {message:{role:'assistant',content:'Sajten är klar'}};
 if(round===3){assert.match(payload.messages.at(-1).content,/granskning misslyckades/);return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'read_file',arguments:{path:'app.js'}}}]}};}
 if(round===4){const file=JSON.parse(payload.messages.at(-1).content);return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'app.js',content:'document.body.dataset.greeting="Hej";',expectedHash:file.hash}}}]}};}
 return {message:{role:'assistant',content:'Sajten är rättad.'}};
 }});assert.equal(round,5);assert.equal(state.siteValidation.passed,true);assert.ok(state.steps.some(step=>step.kind==='validation'&&step.status==='failed'));assert.ok(!(await readFile(path.join(dir,'app.js'),'utf8')).includes('prompt('));
 }finally{await rm(dir,{recursive:true,force:true});}
});


test('API-inspektion behåller rå JSON/status, sparas inte och respekterar offline',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-raw-api-'));let calls=0;try{const sources=new SourceLibrary(dir,{fallback:async()=>{calls++;return {status:200,text:'{"ok":true}',contentType:'application/json'};}});const result=await sources.requestApi('https://example.com/api');assert.equal(JSON.parse(result.text).ok,true);assert.equal(result.status,200);assert.equal((await sources.list()).length,0);await sources.setOffline(true);await assert.rejects(sources.requestApi('https://example.com/api'),/Offline/);assert.equal(calls,1);}finally{await rm(dir,{recursive:true,force:true});}
});

test('Firecrawl-testknappen går förbi cache, kräver nyckel och respekterar offline',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'la-firecrawl-test-'));let calls=0,configured=true;const library=new SourceLibrary(dir,{client:{configured:()=>configured,search:async(query,options)=>{calls++;assert.equal(options.limit,1);return [];}}});
 try{assert.equal((await library.testConnection()).ok,true);await library.testConnection();assert.equal(calls,2);assert.equal((await library.list()).length,0);await library.setOffline(true);await assert.rejects(library.testConnection(),/Offline/);assert.equal(calls,2);await library.setOffline(false);configured=false;await assert.rejects(library.testConnection(),/saknas/);assert.equal(calls,2);}finally{await rm(dir,{recursive:true,force:true});}
});
