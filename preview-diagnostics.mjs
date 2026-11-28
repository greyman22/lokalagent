import {selectionBridge} from './visual-selection.mjs';
import {readFile,mkdir,appendFile} from 'node:fs/promises';
import path from 'node:path';
import {hash} from './workspace-files.mjs';
import {redactSecrets} from './config.mjs';
export class PreviewDiagnostics{
 constructor(directory){this.directory=directory;this.events=new Map();this.waiters=new Map();}
 async add(root,event){const allowed=['ready','error','resource-error','unhandledrejection','console-log','console-warn','console-error'];if(!allowed.includes(event.kind))throw Error('Okänd previewhändelse.');const entry={time:new Date().toISOString(),kind:event.kind,message:redactSecrets(String(event.message||'').slice(0,2500)),file:String(event.file||'').slice(0,300),check:typeof event.check==='string'?event.check.slice(0,60):undefined};const list=this.events.get(root)||[];list.push(entry);this.events.set(root,list.slice(-100));await mkdir(this.directory,{recursive:true});await appendFile(path.join(this.directory,hash(root)+'.jsonl'),JSON.stringify(entry)+'\n','utf8');const waiter=this.waiters.get(root);if(waiter&&entry.kind==='ready'&&entry.check===waiter.id)waiter.resolve();return entry;}
 async list(root){if(this.events.has(root))return this.events.get(root);try{const text=await readFile(path.join(this.directory,hash(root)+'.jsonl'),'utf8');return text.trim().split('\n').slice(-100).filter(Boolean).map(line=>JSON.parse(line));}catch(e){if(e.code!=='ENOENT')throw e;return [];}}
 async check(root,state,signal){const id=hash(root+Date.now()+Math.random()).slice(0,20);let ready=false;await new Promise(resolve=>{const timer=setTimeout(done,15000);const abort=()=>done();const self=this;function done(){clearTimeout(timer);signal?.removeEventListener('abort',abort);self.waiters.delete(root);resolve();}this.waiters.set(root,{id,resolve:()=>{ready=true;done();}});state.previewRequest={id,awaiting:true};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)done();});state.previewRequest.awaiting=false;signal?.throwIfAborted();const events=(await this.list(root)).filter(entry=>entry.check===id);return {verified:ready,passed:ready&&!events.some(event=>['error','resource-error','unhandledrejection','console-error'].includes(event.kind)),errors:events.filter(event=>['error','resource-error','unhandledrejection','console-error'].includes(event.kind)),note:ready?'Sidan laddades och observerades i preview. Detta är inte ett fullständigt interaktionstest.':'Ingen browserrapport kom tillbaka. Preview är inte verifierad.'};}
}
export function previewBridge(nonce){return `(()=>{
 const nonce=${JSON.stringify(nonce)},check=new URL(location.href).searchParams.get('check')||'';
 const send=(kind,message,file='')=>parent.postMessage({type:'lokal-preview-event',nonce,event:{kind,message:String(message).slice(0,2500),file,check}},'*');
 const format=value=>{try{return typeof value==='string'?value:JSON.stringify(value);}catch{return String(value);}};
 for(const level of ['log','warn','error']){const original=console[level].bind(console);console[level]=(...args)=>{original(...args);send('console-'+level,args.slice(0,5).map(format).join(' '));};}
 window.addEventListener('error',event=>{if(event.target&&event.target!==window){const target=event.target;send('resource-error','Kunde inte ladda resurs',target.getAttribute?.('src')||target.getAttribute?.('href')||'');}else send('error',event.message,event.filename||'');},true);
 window.addEventListener('unhandledrejection',event=>send('unhandledrejection',event.reason?.message||event.reason));
 ${selectionBridge(nonce)}
 const ready=()=>setTimeout(()=>send('ready','Preview laddad'),900);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();`;}
export function injectPreview(html,bridgeUrl,scenarioUrl){let scripts='<script src="'+bridgeUrl+'"></script>'+(scenarioUrl?'<script src="'+scenarioUrl+'"></script>':'');if(/<head\b[^>]*>/i.test(html))return html.replace(/<head\b[^>]*>/i,match=>match+scripts);return scripts+html;}
