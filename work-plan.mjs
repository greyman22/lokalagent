import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {projectKey} from './project-memory.mjs';
import {redactSecrets} from './config.mjs';
const stamp=()=>new Date().toISOString();
export function validateItems(items){
 if(!Array.isArray(items)||!items.length||items.length>12)throw Error('En plan ska ha 1–12 moment.');
 return items.map(item=>{
  if(typeof item.title!=='string'||!item.title.trim()||item.title.length>160||typeof item.prompt!=='string'||!item.prompt.trim()||item.prompt.length>5000||!Array.isArray(item.criteria)||!item.criteria.length||item.criteria.length>8||item.criteria.some(c=>typeof c!=='string'||!c.trim()||c.length>600))throw Error('Varje moment behöver rubrik, uppgift och 1–8 färdigkriterier.');
  return {id:randomBytes(10).toString('hex'),title:redactSecrets(item.title.trim()),prompt:redactSecrets(item.prompt.trim()),criteria:item.criteria.map(c=>redactSecrets(c.trim())),status:'pending',attempts:[]};
 });
}
export class WorkPlans{
 constructor(directory){this.directory=directory;this.queue=Promise.resolve();this.loaded=new Map();}
 async read(root){const key=projectKey(root);if(this.loaded.has(key))return structuredClone(this.loaded.get(key));let data;
  try{data=JSON.parse(await readFile(path.join(this.directory,key+'.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;data={version:1,revision:0,status:'draft',goal:'',items:[],history:[]};}
  if(['running','pausing','planning'].includes(data.status)||data.items.some(i=>i.status==='running')){data.status='paused';data.interruptedAt=stamp();for(const item of data.items)if(item.status==='running'){item.status='interrupted';item.error='Servern startades om. Läs logg/ändringar före ett nytt försök.';}data.revision++;await this.persist(root,data);}
  this.loaded.set(key,data);return structuredClone(data);
 }
 async view(root){await this.queue;return this.read(root);}
 async persist(root,data){await mkdir(this.directory,{recursive:true});const file=path.join(this.directory,projectKey(root)+'.json'),temp=file+'.'+randomBytes(4).toString('hex')+'.tmp';await writeFile(temp,JSON.stringify(data,null,2),'utf8');await rename(temp,file);}
 mutate(root,fn,revision){const task=this.queue.then(async()=>{const data=await this.read(root);if(revision!==undefined&&revision!==data.revision)throw Error('Planen har ändrats. Läs om innan du sparar.');await fn(data);data.revision++;data.updatedAt=stamp();await this.persist(root,data);this.loaded.set(projectKey(root),data);return structuredClone(data);});this.queue=task.catch(()=>{});return task;}
 async replace(root,{goal,items,revision}){if(typeof goal!=='string'||!goal.trim()||goal.length>6000)throw Error('Beskriv målet med 1–6000 tecken.');const next=validateItems(items);return this.mutate(root,data=>{if(data.items.length){data.history.push({goal:data.goal,items:data.items,status:data.status,archivedAt:stamp()});}data.goal=redactSecrets(goal.trim());data.items=next;data.status='draft';delete data.error;},revision);}
 async edit(root,input){return this.mutate(root,data=>{
  const item=data.items.find(i=>i.id===input.id);if(!item)throw Error('Momentet finns inte.');if(['running','completed','review'].includes(item.status))throw Error('Ändra bara återstående eller misslyckade moment.');
  if(input.remove){data.history.push({removedAt:stamp(),item:structuredClone(item)});data.items=data.items.filter(i=>i.id!==item.id);return;}
  const [next]=validateItems([input]);data.history.push({editedAt:stamp(),item:structuredClone(item)});Object.assign(item,next,{id:item.id,attempts:item.attempts});data.status='paused';
 },input.revision);}
 async add(root,input){const [item]=validateItems([input]);return this.mutate(root,data=>{if(data.items.length>=12)throw Error('Högst 12 moment per plan.');data.items.push(item);if(data.status==='completed')data.status='paused';},input.revision);}
 async approve(root,input){return this.mutate(root,data=>{const item=data.items.find(i=>i.id===input.id);if(item?.status!=='review')throw Error('Momentet är inte klart för granskning.');if(!Array.isArray(input.checked)||item.criteria.some((_,i)=>input.checked[i]!==true))throw Error('Bekräfta samtliga färdigkriterier.');item.status='completed';item.acceptance={source:'user',at:stamp(),checked:input.checked};data.status=data.items.every(i=>i.status==='completed')?'completed':'paused';},input.revision);}
}

// Paus sker vid nästa säkra gräns, aldrig mitt i en filskrivning.
export class PauseGate{
 constructor(){this.paused=false;this.waiters=[];}
 pause(){this.paused=true;}
 resume(){this.paused=false;for(const resolve of this.waiters.splice(0))resolve();}
 async checkpoint(signal){signal?.throwIfAborted();if(!this.paused)return;await new Promise((resolve,reject)=>{const done=()=>{signal?.removeEventListener('abort',abort);resolve();};const abort=()=>{this.waiters=this.waiters.filter(w=>w!==done);reject(signal.reason||Error('Avbruten'));};this.waiters.push(done);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();});signal?.throwIfAborted();}
}
