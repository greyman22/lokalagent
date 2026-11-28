import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createTools} from '../tools.mjs';
import {agentTurn} from '../agent.mjs';
test('Utvecklingsverktyg: sökning, radnummer, gränser och undantagna mappar',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'agent-tools-'));const root=path.join(base,'work');await mkdir(root);await mkdir(path.join(root,'runtime'));await writeFile(path.join(root,'runtime','hidden.txt'),'hemligt');await writeFile(path.join(root,'.env'),'SECRET=123');await writeFile(path.join(base,'outside.txt'),'privat');await writeFile(path.join(root,'code.js'),'first\nneedle\nthird');
 try{const t=createTools(root);assert.match((await t.execute('read_file',{path:'code.js',startLine:2,lineCount:1})).text,/2: needle/);
 assert.equal((await t.execute('search_files',{query:'needle',mode:'content'})).matches[0].line,2);
 assert.equal((await t.execute('search_files',{query:'hidden'})).matches.length,0);
 for(const p of ['../outside.txt','.env','runtime/hidden.txt',path.join(root,'code.js')])await assert.rejects(t.execute('read_file',{path:p}));
 await assert.rejects(t.execute('run_command',{command:'anything'}));assert.equal((await t.execute('git_read')).available,false);
 const info=await t.execute('project_info');assert.deepEqual(info.files,['code.js']);
 }finally{await rm(base,{recursive:true,force:true});}
});
test('Agent: verkligt filverktyg, följdfråga, fel från verktyg och logg utan filtext',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'agent-turn-'));await writeFile(path.join(root,'sample.txt'),'PRIVATE_TEST_VALUE');const state={};let rounds=0;
 try{
 const history=await agentTurn({root,model:'fake',prompt:'Läs sample.txt',state,logDir:path.join(root,'logs'),request:async payload=>{
  rounds++;if(rounds===1)return {message:{role:'assistant',content:'',tool_calls:[{function:{name:'read_file',arguments:{path:'../outside.txt'}}},{function:{name:'read_file',arguments:{path:'sample.txt'}}}]}};
  assert.match(payload.messages.at(-1).content,/PRIVATE_TEST_VALUE/);assert.match(payload.messages.at(-2).content,/error/);return {message:{role:'assistant',content:'Här är svaret.'}};
 }});
 assert.equal(state.trace.length,2);assert.equal(state.trace[0].status,'FAIL');assert.equal(state.trace[1].status,'PASS');assert.equal(history.length,2);
 const log=await readFile(state.log,'utf8');assert.ok(!log.includes('PRIVATE_TEST_VALUE'));assert.match(log,/complete/);
 await agentTurn({root,model:'fake',prompt:'Följdfråga',history,state:{},logDir:path.join(root,'logs'),request:async payload=>{assert.equal(payload.messages[1].content,'Läs sample.txt');assert.equal(payload.messages[2].content,'Här är svaret.');return {message:{role:'assistant',content:'Följdsvar'}};}});
 }finally{await rm(root,{recursive:true,force:true});}
});
test('Agent stoppar verktygsloop och avbruten körning',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'agent-loop-'));
 try{await assert.rejects(agentTurn({root,model:'fake',prompt:'loop',state:{},logDir:root,request:async()=>({message:{role:'assistant',content:'',tool_calls:[{function:{name:'unknown',arguments:{}}}]}})}),/modellrundor/);
 const controller=new AbortController();controller.abort();await assert.rejects(agentTurn({root,model:'fake',prompt:'stop',state:{},logDir:root,signal:controller.signal,request:()=>{throw Error('Ska inte anropas');}}),/abort/i);
 }finally{await rm(root,{recursive:true,force:true});}
});
