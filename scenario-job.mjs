import {ChangeSet} from './changes.mjs';
import {hash} from './workspace-files.mjs';
import {mkdir,realpath,writeFile,rename,readFile} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {writeProjectFile} from './workspace-files.mjs';
import {agentTurn} from './agent.mjs';
import {validateSite} from './site-validation.mjs';
import {scenarioPrompt,requiredBrowserChecks} from './scenario-contract.mjs';
export async function runBuildScenario({projectRoot,model,state,projects,previewToken,dataDir,learning,sources,request,review,signal}){
 const directory=path.join(dataDir,'scenarios');await mkdir(directory,{recursive:true});state.file=path.join(directory,state.id+'.json');
 const persist=async(overrides={})=>{const temp=state.file+'.tmp';await writeFile(temp,JSON.stringify({...state,...overrides},null,2),'utf8');await rename(temp,state.file);};
 const step=label=>{const item={label,time:new Date().toISOString()};state.steps.push(item);state.current=label;return item;};
 let root,history=[];
 async function turn(prompt){const t={id:randomBytes(10).toString('hex'),model,startedAt:new Date().toISOString(),running:true,trace:[],steps:[]};state.turn=t;state.turns.push(t);try{history=await agentTurn({root,model,prompt,history,state:t,changes:new ChangeSet(path.join(dataDir,'changes'),t.id,root),allowWrite:true,requireWrite:true,learning,sources,logDir:path.join(dataDir,'agent-logs'),request,signal});history=history.map((message,i)=>i>=history.length-2?{...message,runId:t.id}:message);t.outcome='completed';}catch(e){t.error=e.message;t.outcome='failed';throw e;}finally{t.running=false;t.finishedAt=new Date().toISOString();t.durationMs=Date.now()-Date.parse(t.startedAt);step('Identifierar lärdomar och processbrister');t.learning=await learning.observe(t,{root,review});await persist();}}
 async function browser(width=900){state.viewport=width;state.browserNonce=randomBytes(16).toString('hex');state.awaitingBrowser=false;step('Kör interaktionstester i appens webbläsare');await persist();const report=await new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),45000);const abort=()=>{clearTimeout(timer);resolve(null);};signal.addEventListener('abort',abort,{once:true});state.resolveBrowser=checks=>{clearTimeout(timer);signal.removeEventListener('abort',abort);resolve(checks);};state.awaitingBrowser=true;});state.resolveBrowser=null;state.awaitingBrowser=false;signal.throwIfAborted();if(report){for(const name of requiredBrowserChecks)if(!report.some(check=>check.name===name))report.push({name,status:'FAIL',detail:'Den obligatoriska browserkontrollen saknas i rapporten.'});}return report||[{name:'Webbläsarprov',status:'SKIP',detail:'Ingen rapport från appfliken inom 45 sekunder. Kontrollera att fliken är öppen. Interaktion är inte verifierad.'}];}
 try{
  step('Skapar separat scenario-projekt');await persist();const relative='agent-scenarios/'+state.id;
  await writeProjectFile(projectRoot,{path:relative+'/SCENARIO.md',content:scenarioPrompt});root=await realpath(path.join(projectRoot,relative));state.root=root;const project=await projects.add('Byggprov · '+new Date().toLocaleString('sv-SE',{timeZone:'Europe/Stockholm'}),root);state.resultProjectId=project.id;state.previewBase=`/preview/${previewToken}/${project.id}/`;
  step('Bygger Lilla verkstan med vald lokal modell');await turn(scenarioPrompt);signal.throwIfAborted();
  step('Granskar filer och resurser');let validation=await validateSite(root);state.staticChecks=validation.checks;
  if(!validation.passed){step('Rättar fel från statisk granskning');await turn('Rätta följande faktiska fel med read_file/write_file, bevara kraven i SCENARIO.md: '+JSON.stringify(validation.checks.filter(c=>c.status==='FAIL')));validation=await validateSite(root);state.staticChecks=validation.checks;}
  state.browserChecks=[];for(const width of [900,390])state.browserChecks.push(...(await browser(width)).map(check=>({...check,name:width+'px · '+check.name})));
  if(state.browserChecks.some(c=>c.status==='FAIL')){step('Rättar fel från webbläsarprovet');await turn('Rätta följande reproducerade funktionsfel. Använd SCENARIO.md som kontrakt. Ändra riktiga filer med verktygen: '+JSON.stringify(state.browserChecks.filter(c=>c.status==='FAIL')));state.staticChecks=(await validateSite(root)).checks;state.browserChecks=[];for(const width of [900,390])state.browserChecks.push(...(await browser(width)).map(check=>({...check,name:width+'px · '+check.name})));}
  const checks=[...(state.staticChecks||[]),...(state.browserChecks||[])];state.summary={pass:checks.filter(c=>c.status==='PASS').length,fail:checks.filter(c=>c.status==='FAIL').length,skip:checks.filter(c=>c.status==='SKIP').length};
  state.outcome=state.summary.fail?'failed':state.summary.skip?'needs-review':'completed';
  for(const check of checks.filter(c=>c.status!=='PASS'))await learning.upsert('issues',{id:'scenario-'+check.name,title:check.name,text:check.detail||'Funktionskravet uppfylldes inte.',status:'open',source:'Byggscenario: '+state.id},state.id);
  if(state.outcome==='completed'){
    let snippet;try{const source=await readFile(path.join(root,'app.js'),'utf8');if(!/password|api[_-]?key|secret|bearer/i.test(source))snippet=source.slice(0,3000);}catch{}
    await learning.upsert('recipes',{id:'tested-static-site',title:'Filtrering, tema och kontaktformulär utan beroenden',text:'Lilla verkstan klarade statisk kontroll och DOM-kontrakt vid 900/390px. Referens för uppdelning i HTML/CSS/JS. Kodutdraget är högst 3000 tecken och kan vara ofullständigt; anpassa och testa i nästa projekt.',tags:['html','javascript','sajt','filter'],status:'verified',source:'Godkänt scenario: statiska kontroller och browserkontrakt',project:root,files:['index.html','style.css','app.js'],...(snippet?{snippet}:{})},state.id);
  }
  step('Byggprovet är granskat');
 }catch(e){state.error=e.message;state.outcome=signal.aborted?'stopped':'failed';await learning.upsert('issues',{title:'Byggscenario kunde inte slutföras',text:e.message.slice(0,1500),source:'Byggscenario',status:'open'},state.id).catch(()=>{});}
 finally{if(root){try{const directory=path.join(dataDir,'conversations');await mkdir(directory,{recursive:true});const file=path.join(directory,hash(root)+'.json');await writeFile(file+'.tmp',JSON.stringify({model,history,runs:state.turns}),'utf8');await rename(file+'.tmp',file);}catch(e){state.persistenceError=e.message;}}state.awaitingBrowser=false;state.resolveBrowser=null;state.finishedAt=new Date().toISOString();await persist({running:false});state.running=false;}
}






