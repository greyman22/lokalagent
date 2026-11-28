import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,symlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {writeProjectFile,hash} from '../workspace-files.mjs';
import {agentTurn} from '../agent.mjs';
import {createTools} from '../tools.mjs';
import {ProjectStore} from '../projects.mjs';
import {createApp} from '../server.mjs';
test('Skrivverktyg skapar, uppdaterar med hash och bevarar backup',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-write-'));const root=path.join(base,'project');await mkdir(root);const backupDir=path.join(base,'backups');
 try{const created=await writeProjectFile(root,{path:'site/index.html',content:'<h1>Hej</h1>'},{backupDir});assert.equal(created.action,'created');
 await assert.rejects(writeProjectFile(root,{path:'site/index.html',content:'overwrite'},{backupDir}),/expectedHash/);
 const tools=createTools(root,{allowWrite:true,backupDir});const info=await tools.execute('read_file',{path:'site/index.html'});assert.equal(info.hash,hash('<h1>Hej</h1>'));
 const saved=await tools.execute('write_file',{path:'site/index.html',expectedHash:info.hash,content:'<h1>Hello world</h1>'});assert.equal(saved.action,'updated');assert.equal(await readFile(saved.backup,'utf8'),'<h1>Hej</h1>');assert.equal(await readFile(path.join(root,'site/index.html'),'utf8'),'<h1>Hello world</h1>');
 await assert.rejects(writeProjectFile(root,{path:'site/index.html',expectedHash:info.hash,content:'stale'},{backupDir}),/expectedHash/);
 for(const file of ['../outside.txt','.env','runtime/test.txt','hello.cmd','NUL.txt','a:stream','nested/../bad.txt',path.join(root,'absolute.txt')])await assert.rejects(writeProjectFile(root,{path:file,content:'blocked'},{backupDir}));
 await assert.rejects(createTools(root).execute('write_file',{path:'read-only.txt',content:'no'}));
 }finally{await rm(base,{recursive:true,force:true});}
});
test('Skrivverktyg avvisar länk till annan mapp',async t=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-link-'));const root=path.join(base,'project');const outside=path.join(base,'outside');await mkdir(root);await mkdir(outside);
 try{try{await symlink(outside,path.join(root,'alias'),process.platform==='win32'?'junction':'dir');}catch(e){if(e.code==='EPERM'){t.skip('Körmiljön tillåter inte skapande av länkar.');return;}throw e;}await assert.rejects(writeProjectFile(root,{path:'alias/index.html',content:'no'}));assert.equal((await readdir(outside)).length,0);}finally{await rm(base,{recursive:true,force:true});}
});
test('Agenten skapar en sajt med verktyget och loggar utan källkod',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-site-'));const state={};let turn=0;
 try{await agentTurn({root:base,model:'fake',prompt:'Skapa en sajt',state,allowWrite:true,logDir:path.join(base,'logs'),request:async payload=>{
 assert.ok(payload.tools.some(t=>t.function.name==='write_file'));
 if(++turn===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'index.html',content:'<meta name="viewport" content="width=device-width"><h1>UNIQUE_SITE_TEXT</h1>'}}},{function:{name:'write_file',arguments:{path:'style.css',content:'body{color:green}'}}}]}};
 assert.equal(JSON.parse(payload.messages.at(-1).content).action,'created');return {message:{role:'assistant',content:'Sajten är skapad.'}};
 }});assert.deepEqual(state.changedFiles,['index.html','style.css']);assert.equal(await readFile(path.join(base,'index.html'),'utf8'),'<meta name="viewport" content="width=device-width"><h1>UNIQUE_SITE_TEXT</h1>');assert.ok(!(await readFile(state.log,'utf8')).includes('UNIQUE_SITE_TEXT'));}finally{await rm(base,{recursive:true,force:true});}
});
test('Projektlista sparas, väljs och preview skyddar API och mappgränser',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-project-'));const root=path.join(base,'HelloWorld');const other=path.join(base,'other');await mkdir(root);await mkdir(other);await writeFile(path.join(root,'index.html'),'<h1>Hello world</h1>');await writeFile(path.join(root,'style.css'),'body{color:green}');await writeFile(path.join(root,'.env'),'SECRET');
 const dataDir=path.join(base,'data');const seed={id:'hello-world',name:'Hello world',path:root};const server=createApp(base,{dataDir,seedProject:seed,modelRequest:async payload=>{
 if(payload.messages.at(-1).role==='user')return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:'index.html',expectedHash:hash('<h1>Hello world</h1>'),content:'<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="style.css"><h1>Hello from agent</h1><script src="app.js"></script>'}}},{function:{name:'write_file',arguments:{path:'app.js',content:'document.querySelector("h1").onclick=()=>{};'}}}]}};
 return {message:{role:'assistant',content:'Sajten är uppdaterad.'}};
}});
 const request=(relative,options={})=>new Promise(resolve=>{const req=Readable.from(options.body?[Buffer.from(JSON.stringify(options.body))]:[]);req.url=relative;req.method=options.body?'POST':'GET';req.headers={host:'127.0.0.1:3210',...(options.body?{'content-type':'application/json'}:{}),...options.headers};req.socket={localPort:3210};let status=200;const headers={};server.emit('request',req,{setHeader(k,v){headers[k.toLowerCase()]=v;},writeHead(code,values={}){status=code;Object.assign(headers,values);},end(text){resolve({status,headers,text:Buffer.isBuffer(text)?text.toString():text,data:()=>JSON.parse(text)});}});});
 try{const html=await request('/');const token=html.text.match(/name="agent-token" content="([a-f0-9]+)"/)[1];const headers={'x-agent-token':token};
 assert.match(html.text,/id="toggle-projects"/);assert.match(html.text,/sandbox="allow-scripts"/);assert.ok(!html.text.includes('allow-same-origin'));assert.ok(!html.text.includes('run-tests'));
 assert.equal((await request('/api/projects')).status,403);
 const list=await request('/api/projects',{headers});assert.equal(list.data().projects[0].name,'Hello world');
 const selected=await request('/api/projects/select',{headers,body:{id:'hello-world'}});assert.equal(selected.status,200);const preview=selected.data().previewBase;
 const page=await request(preview+'index.html');assert.equal(page.status,200);assert.match(page.text,/Hello world/);assert.match(page.headers['content-security-policy'],/sandbox allow-scripts/);assert.match(page.headers['content-security-policy'],/connect-src 'none'/);
 assert.equal((await request(preview+'style.css')).status,200);
 assert.equal((await request(preview+'.env')).status,403);
 assert.equal((await request(preview+'..%2f..%2foutside.html')).status,404);
 assert.equal((await request('/api/projects',{headers:{...headers,origin:'null'}})).status,403);
 const started=await request('/api/agent',{headers,body:{model:'qwen3:8b',prompt:'Skapa Hello world'}});assert.equal(started.status,202);
 let finished;for(let i=0;i<100;i++){finished=(await request('/api/agent',{headers})).data();if(!finished.running)break;await new Promise(resolve=>setTimeout(resolve,10));}
 assert.equal(finished.running,false);assert.equal(finished.error,undefined);assert.deepEqual(finished.changedFiles,['index.html','app.js']);assert.equal(finished.messages.length,2);
 assert.match((await request(preview+'index.html')).text,/Hello from agent/);assert.equal((await request(preview+'app.js')).status,200);
 const diskChat=JSON.parse(await readFile(path.join(dataDir,'conversations',hash(selected.data().project.path)+'.json'),'utf8'));assert.equal(diskChat.history.length,2);
 const added=await request('/api/projects',{headers,body:{name:'Other',path:other}});assert.equal(added.status,201);
 await request('/api/projects/select',{headers,body:{id:added.data().id}});
 const files=await request('/api/tools',{headers,body:{name:'list_files',arguments:{}}});assert.deepEqual(files.data().entries,[]);assert.equal((await request('/api/agent',{headers})).data().messages.length,0);
 const restored=await new ProjectStore(dataDir).load();assert.equal(restored.projects.length,2);assert.equal(restored.selectedId,added.data().id);
 assert.match(await readFile(path.join(dataDir,'events.jsonl'),'utf8'),/project-selected/);
 }finally{server.close();await rm(base,{recursive:true,force:true});}
});




test('Agent normaliserar fullständig projektväg och skapar riktiga filer',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'agent-absolute-'));const state={};let round=0;
 try{await agentTurn({root,model:'fake',prompt:'Skapa sajt',state,allowWrite:true,requireWrite:true,logDir:path.join(root,'logs'),request:async payload=>{
  if(++round===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'list_files',arguments:{path:root}}}]}};
  if(round===2){assert.ok(!JSON.parse(payload.messages.at(-1).content).error);return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'write_file',arguments:{path:path.join(root,'index.html'),content:'<meta name="viewport" content="width=device-width"><h1>Hello world</h1>'}}}]}};}
  return {message:{role:'assistant',content:'Sidan är skapad.'}};
 }});assert.equal(state.trace[0].arguments.path,'.');assert.equal(state.trace[1].arguments.path,'index.html');assert.equal(await readFile(path.join(root,'index.html'),'utf8'),'<meta name="viewport" content="width=device-width"><h1>Hello world</h1>');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('Agent avvisar fiktivt resultat och kräver filskrivning för skapauppgift',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'agent-fiction-'));
 try{for(const answer of ['Jag använder en fiktiv arbetsmapp.','Här är kod som du kan klistra in.']){const state={};let rounds=0;await assert.rejects(agentTurn({root,model:'fake',prompt:'Skapa sajt',allowWrite:true,requireWrite:true,state,logDir:path.join(root,'logs'),request:async()=>{rounds++;return {message:{role:'assistant',content:answer}};}}),/fiktiv|sparade inga filer/);assert.equal(rounds,2);assert.equal(state.text,undefined);const log=await readFile(state.log,'utf8');assert.match(log,/recovery/);assert.ok(!log.includes('"event":"complete"'));}}
 finally{await rm(root,{recursive:true,force:true});}
});
test('Agent återhämtar fel och kan inte normalisera sökväg utanför projektet',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'agent-path-recovery-'));const state={};let round=0;
 try{await agentTurn({root,model:'fake',prompt:'Visa filer',state,logDir:path.join(root,'logs'),request:async payload=>{
  round++;if(round===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'list_files',arguments:{path:path.dirname(root)}}}]}};
  if(round===2)return {message:{role:'assistant',content:'Jag saknar åtkomst.'}};
  if(round===3){assert.equal(payload.messages.at(-1).role,'system');return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'list_files',arguments:{path:'.'}}}]}};}
  return {message:{role:'assistant',content:'Projektet är tillgängligt.'}};
 }});assert.equal(state.trace[0].status,'FAIL');assert.equal(state.trace[1].status,'PASS');assert.equal(round,4);
 }finally{await rm(root,{recursive:true,force:true});}
});



