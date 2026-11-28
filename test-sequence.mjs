import {appendFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
export async function runSequence({call,root,model,development=false,logDir,state}) {
  await mkdir(logDir,{recursive:true});
  const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex');
  state.log=path.join(logDir,'access-'+id+'.jsonl');state.steps=[];state.running=true;
  const log=record=>appendFile(state.log,JSON.stringify({time:new Date().toISOString(),...record})+'\n','utf8');
  await log({event:'start',version:1,root,requestedModel:model||null});
  async function step(name,fn) {
    const started=Date.now();state.current=name;await log({event:'step-start',name});
    let entry;
    try {entry={name,status:'PASS',details:await fn()};}
    catch(e) {entry={name,status:e.skip?'SKIP':'FAIL',error:e.message};}
    entry.durationMs=Date.now()-started;
    await log({event:'step-result',...entry});state.steps.push(entry);
  }
  const check=(ok,message)=>{if(!ok) throw Error(message);};
  const ok=async(route,body,extra)=>{const r=await call(route,body,extra);if(r.status!==200) throw Error(`HTTP ${r.status}: ${r.data.error||'Okänt fel'}`);return r.data;};
  const skip=reason=>{const e=Error(reason);e.skip=true;throw e;};
  let file,content,models;
  await step('Lista arbetsmapp',async()=>{const d=await ok('/api/files');check(d.root===root,'Arbetsmappen ändrades under testet.');check(Array.isArray(d.entries),'Ogiltig kataloglista');return {entries:d.entries.length,truncated:d.truncated};});
  await step('Skapa provfil',async()=>{const d=await ok('/api/write-test',{});file=d.file;return {file};});
  await step('Läs provfil',async()=>{if(!file) skip('Provfil kunde inte skapas.');const d=await ok('/api/read?path='+encodeURIComponent(file));check(d.text==='Lokal Agent: skrivtest lyckades.\n','Filinnehållet avviker från skrivtestet.');content=d.text;return {characters:content.length};});
  await step('Avvisa absolut filsökväg',async()=>{const r=await call('/api/read?path='+encodeURIComponent(path.join(root,file||'test.txt')));check(r.status===400,'Absolut sökväg avvisades inte.');return {httpStatus:r.status};});
  await step('Avvisa katalogtraversering',async()=>{const r=await call('/api/read?path='+encodeURIComponent('../lokal-agent-outside-probe.txt'));check(r.status===400,'Sökväg utanför mappen avvisades inte.');return {httpStatus:r.status,note:'Kontrollerar avvisning, inte åtkomst till någon befintlig fil utanför mappen.'};});
  await step('Avvisa anrop utan token',async()=>{const r=await call('/api/files',undefined,{'X-Agent-Token':''});check(r.status===403,'Anrop utan token avvisades inte.');return {httpStatus:r.status};});
  await step('Avvisa främmande webbursprung',async()=>{const r=await call('/api/files',undefined,{Origin:'https://example.com'});check(r.status===403,'Främmande Origin avvisades inte.');return {httpStatus:r.status};});
  for(const [name,url,json] of [['Extern webbsida','https://example.com',false],['Externt JSON-API','https://api.github.com/repos/nodejs/node',true]]) {
    await step(name,async()=>{const d=await ok('/api/fetch',{url});check(d.status>=200&&d.status<300,`Extern HTTP-status ${d.status}`);check(d.text?.length>0,'Tomt svar');if(json) check(JSON.parse(d.text).full_name==='nodejs/node','Oväntat API-svar');return {url,httpStatus:d.status,characters:d.text.length,contentType:d.contentType};});
  }
  await step('Installerade Ollama-modeller',async()=>{const d=await ok('/api/models');models=d.models;check(models.length>0,'Ollama rapporterar inga installerade modeller.');if(!model) model=models[0];check(models.includes(model),'Vald modell finns inte i Ollamas modellista.');return {models,selectedModel:model};});
  await step('Modellsvar med provfil som underlag',async()=>{if(!models?.includes(model)) skip('Ingen tillgänglig modell.');if(!content) skip('Läsning av provfil misslyckades.');const d=await ok('/api/chat',{model,prompt:'Återge exakt hela raden i följande fil, utan inledning eller förklaring:\n\n'+content});check(typeof d.text==='string'&&d.text.trim().length>0,'Modellen gav inget textsvar.');check(d.text.includes(content.trim()),'Modellen svarade men återgav inte provfilens rad korrekt: '+d.text.slice(0,500));return {model:d.model,response:d.text.slice(0,2000)};});
  if(development){
    await step('Utvecklingsverktyg: projektöversikt',async()=>{const d=await ok('/api/tools',{name:'project_info',arguments:{}});check(d.root===root,'Fel projektrot.');return {files:d.files.length,node:d.node,manifests:d.manifests};});
    await step('Utvecklingsverktyg: filsökning och radnummer',async()=>{if(!file)skip('Ingen provfil.');const found=await ok('/api/tools',{name:'search_files',arguments:{query:file,mode:'name'}});check(found.matches.some(m=>m.path===file),'Provfilen hittades inte.');const read=await ok('/api/tools',{name:'read_file',arguments:{path:file}});check(read.text.includes('1: '+content.trim()),'Radnumrerad läsning misslyckades.');return {file,matches:found.matches.length};});
    await step('Utvecklingsverktyg: Git-status',async()=>{const d=await ok('/api/tools',{name:'git_read',arguments:{mode:'status'}});if(!d.available)skip(d.message);return {available:true,characters:d.text.length};});
    async function awaitAgent(){const deadline=Date.now()+620000;while(Date.now()<deadline){const d=await ok('/api/agent?session=test');if(!d.running){if(d.error)throw Error(d.error);return d;}await new Promise(resolve=>setTimeout(resolve,1000));}throw Error('Agentens test överskred tidsgränsen.');}
    let agentPassed=false;
    const memoryToken='MINNE-'+randomBytes(5).toString('hex');
    await step('Agenten använder filverktyg själv',async()=>{
      if(!file||!models?.includes(model))skip('Provfil eller modell saknas.');
      await ok('/api/agent/new',{session:'test'});
      const r=await call('/api/agent',{session:'test',model,prompt:`Använd read_file för att läsa ${file}. Återge hela filens rad exakt. Kom också ihåg koden ${memoryToken} till nästa fråga. Skriv ut koden efter filraden.`});check(r.status===202,'Agenten kunde inte startas.');
      const d=await awaitAgent();check(d.trace.some(t=>t.name==='read_file'&&t.status==='PASS'&&t.arguments?.path===file),'Modellen läste inte provfilen med read_file.');check(d.text.includes(content.trim()),'Agenten återgav inte provfilens text.');agentPassed=true;return {response:d.text,toolCalls:d.trace.length,log:d.log};
    });
    await step('Agentens samtalshistorik och följdfråga',async()=>{
      if(!agentPassed)skip('Agentens första tur misslyckades.');
      const r=await call('/api/agent',{session:'test',model,prompt:'Vilken MINNE-kod bad jag dig att komma ihåg i förra frågan? Svara bara med koden, använd inte verktyg.'});check(r.status===202,'Följdfrågan kunde inte startas.');const d=await awaitAgent();check(d.text.includes(memoryToken),'Koden från föregående tur saknas i svaret.');return {response:d.text,historyMessages:d.messages.length,log:d.log};
    });
  }
  state.summary={pass:state.steps.filter(s=>s.status==='PASS').length,fail:state.steps.filter(s=>s.status==='FAIL').length,skip:state.steps.filter(s=>s.status==='SKIP').length};
  await log({event:'complete',summary:state.summary,fixture:file||null});state.current=null;state.running=false;
}

