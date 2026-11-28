import {sourceToolDefinitions} from './sources.mjs';
import {fetchPage,webToolDefinition} from './web-fetch.mjs';
import {validateSite,validateToolDefinition} from './site-validation.mjs';
import {writeProjectFile,hash} from './workspace-files.mjs';
import {readdir,realpath,open,stat} from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
const ignored=new Set(['node_modules','runtime','models','bin','obj','dist','build','coverage']);
function visible(name){return !ignored.has(name)&&(!name.startsWith('.')||['.gitignore','.editorconfig'].includes(name));}
const str=(value,fallback='.')=>{if(value===undefined)return fallback;if(typeof value!=='string'||value.length>1000)throw Error('Ogiltig textparameter.');return value;};
const integer=(v,fallback,max)=>{if(v===undefined)return fallback;if(!Number.isInteger(v)||v<1||v>max)throw Error('Ogiltigt radantal/radnummer.');return v;};
export function createTools(root,options={}){
 async function resolve(relative='.'){
  relative=str(relative);if(path.isAbsolute(relative)||relative.split(/[\\/]/).some(p=>p.includes(':')||(!visible(p)&&p!=='.'&&p!=='..')))throw Error('Sökvägen är inte tillåten för agenten.');
  const full=await realpath(path.resolve(root,relative));const rel=path.relative(root,full);
  if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('Utanför arbetsmappen.');
  if(rel.split(path.sep).some(p=>!visible(p)))throw Error('Sökvägen är undantagen.');return full;
 }
 async function read(args){
  const file=await resolve(args.path);const handle=await open(file,'r');
  try{const info=await handle.stat();if(!info.isFile()||info.size>1024*1024)throw Error('Välj en textfil på högst 1 MB.');
   const buffer=Buffer.alloc(1024*1024+1);const {bytesRead}=await handle.read(buffer,0,buffer.length,0);if(bytesRead>1024*1024)throw Error('Filen är för stor.');const text=buffer.subarray(0,bytesRead).toString('utf8');if(text.includes('\0'))throw Error('Binär fil stöds inte.');
   const lines=text.split(/\r?\n/);const start=integer(args.startLine,1,1000000);const count=integer(args.lineCount,80,120);
   return {path:path.relative(root,file),totalLines:lines.length,hash:hash(buffer.subarray(0,bytesRead)),startLine:start,text:lines.slice(start-1,start-1+count).map((line,i)=>`${start+i}: ${line}`).join('\n').slice(0,12000),truncated:lines.length>=start+count||lines.slice(start-1,start-1+count).join('\n').length>12000};
  }finally{await handle.close();}
 }
 async function walk(){const files=[];let scanned=0,truncated=false;
  async function visit(relative,depth){if(depth>8){truncated=true;return;}for(const e of await readdir(await resolve(relative),{withFileTypes:true})){if(++scanned>2000){truncated=true;return;}if(!visible(e.name)||e.isSymbolicLink())continue;const child=path.join(relative,e.name);if(e.isDirectory())await visit(child,depth+1);else if(e.isFile())files.push(child);if(scanned>2000)return;}}
  await visit('.',0);return {files,truncated};
 }
 async function git(mode){
  if(!['status','diff','log'].includes(mode))throw Error('Git stöder status, diff eller log.');
  try{await stat(path.join(root,'.git'));}catch{return {available:false,message:'Arbetsmappen är inte roten i ett Git-repository.'};}
  const args=['--no-pager','-c','core.fsmonitor=false','-c','diff.external=','-c','core.quotePath=false',...(mode==='status'?['status','--short','--untracked-files=no']:mode==='diff'?['diff','--no-ext-diff','--no-textconv','--','.',':(exclude).env*',':(exclude)*.pem',':(exclude)*.key']:['log','-5','--format=%h %s'])];
  return await new Promise((resolve,reject)=>execFile('git',args,{cwd:root,windowsHide:true,timeout:10000,maxBuffer:128*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'}},(error,stdout,stderr)=>error?reject(Error('Git kunde inte läsas: '+(stderr||error.message).slice(0,500))):resolve({available:true,text:stdout.slice(0,16000),truncated:stdout.length>16000})));
 }
 async function execute(name,args={}){
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Verktygsargument måste vara ett objekt.');
  if(name==='list_files'){const relative=str(args.path);const entries=await readdir(await resolve(relative),{withFileTypes:true});return {path:relative,entries:entries.filter(e=>visible(e.name)&&!e.isSymbolicLink()).slice(0,200).map(e=>({name:e.name,type:e.isDirectory()?'directory':'file'})),truncated:entries.length>200};}
  if(name==='read_file')return read(args);
  if(name==='fetch_web')return options.sources?options.sources.read(args.url,{...args,autoContext:options.knowledgeContext,signal:options.signal}):fetchPage(args.url,{signal:options.signal});
  if(['search_web','read_web','search_sources','read_source'].includes(name)){if(!options.sources)throw Error('Källbibliotek saknas.');if(name==='search_web')return options.sources.searchWeb(args.query,{...args,signal:options.signal});if(name==='read_web')return options.sources.read(args.url,{...args,autoContext:options.knowledgeContext,signal:options.signal});if(name==='search_sources')return options.sources.search(args.query,args.category);return options.sources.get(args.id,args);}
  if(['run_project','read_processes','check_preview','read_preview_errors'].includes(name)){
    if(!options.execution||!options.allowWrite)throw Error('Projektkörning är inte aktiverad i denna session.');
    if(name==='run_project')return options.execution.run(root,args.action,options.state,options.signal);
    if(name==='read_processes')return (await options.execution.runner.list(root)).slice(0,4).map(task=>({...task,output:task.output.slice(-6000)}));
    if(name==='check_preview')return options.execution.check(root,options.state,options.signal);
    return options.execution.diagnostics.list(root);
  }
  if(name==='fetch_api'){if(!options.sources)throw Error('Källbibliotek saknas.');return options.sources.requestApi(args.url,{signal:options.signal});}
  if(name==='validate_site')return validateSite(root);
  if(name==='replace_in_file'){
    if(!options.allowWrite)throw Error('Skrivning är inte aktiverad.');
    if(typeof args.oldText!=='string'||!args.oldText||typeof args.newText!=='string')throw Error('Ange oldText och newText.');
    const target=await resolve(args.path);const h=await open(target,'r');let content;try{if((await h.stat()).size>128*1024)throw Error('Filen är för stor.');content=await h.readFile('utf8');}finally{await h.close();}
    if(hash(content)!==args.expectedHash)throw Error('Filen har ändrats. Läs om filen och använd dess hash.');
    const parts=content.split(args.oldText);if(parts.length!==2)throw Error('oldText måste förekomma exakt en gång.');
    return writeProjectFile(root,{path:args.path,content:parts[0]+args.newText+parts[1],expectedHash:args.expectedHash},options);
  }
  if(name==='write_file'){if(!options.allowWrite)throw Error('Skrivning är inte aktiverad.');return writeProjectFile(root,args,options);}
  if(name==='search_files'){
   const query=str(args.query,'');if(!query||query.length>200)throw Error('Ange 1–200 söktecken.');if(!['name','content',undefined].includes(args.mode))throw Error('Sökläge måste vara name eller content.');
   const tree=await walk();const matches=[];let scanned=0;
   for(const file of tree.files){if(matches.length>=40)break;if(args.mode!=='content'){if(file.toLowerCase().includes(query.toLowerCase()))matches.push({path:file});}else{if(++scanned>150)break;try{const f=await resolve(file);if((await stat(f)).size>128*1024)continue;const h=await open(f,'r');let text;try{text=await h.readFile('utf8');}finally{await h.close();}if(text.includes('\0'))continue;const lines=text.split(/\r?\n/);for(let i=0;i<lines.length&&matches.length<40;i++)if(lines[i].toLowerCase().includes(query.toLowerCase()))matches.push({path:file,line:i+1,text:lines[i].slice(0,240)});}catch{}}}
   return {matches,truncated:tree.truncated||matches.length>=40||scanned>150};
  }
  if(name==='project_info'){const tree=await walk();const names=new Set(tree.files.map(f=>path.basename(f)));let scripts={};try{const h=await open(await resolve('package.json'),'r');try{if((await h.stat()).size<65536)scripts=JSON.parse(await h.readFile('utf8')).scripts||{};}finally{await h.close();}}catch{}
   return {root,files:tree.files.slice(0,150),truncated:tree.truncated||tree.files.length>150,manifests:[...names].filter(n=>['package.json','pyproject.toml','Cargo.toml','go.mod','AGENTS.md','README.md'].includes(n)),npmScripts:scripts,node:process.version,platform:process.platform};}
  if(name==='git_read')return git(args.mode||'status');
  throw Error('Okänt eller otillåtet verktyg: '+name);
 }
 return {execute,resolve};
}
const text={type:'string'};
export const toolDefinitions=[
 ['list_files','Lista filer och mappar i arbetsmappen. Använd path="." för projektroten eller en relativ undermapp. Dolda mappar och genererade filer undantas.',{path:text},[]],
 ['read_file','Läs text eller kod med radnummer. Ange relativ sökväg, till exempel index.html. Läs AGENTS.md om den finns innan du analyserar projektet.',{path:text,startLine:{type:'integer'},lineCount:{type:'integer'}},['path']],
 ['search_files','Sök efter filnamn eller bokstavlig text i kod. Begränsad sökning; truncated anger ofullständigt resultat.',{query:text,mode:{type:'string',enum:['name','content']}},['query']],
 ['project_info','Visa projektöversikt, manifest, npm-skript och Node-version.',{},[]],
 ['git_read','Läs Git-status, arbetskatalogens diff eller senaste fem commits. Inga ändringar görs.',{mode:{type:'string',enum:['status','diff','log']}},[]]
].map(([name,description,properties,required])=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}}));

export const writeToolDefinition={type:'function',function:{name:'write_file',description:'Skapa eller uppdatera en textfil inom projektet. Skapar undermappar. Befintliga filer kräver expectedHash från read_file och säkerhetskopieras. Inga radnummer i content. För en webbsida: skapa index.html och vid behov style.css/app.js med relativa asset-länkar.',parameters:{type:'object',properties:{path:{type:'string'},content:{type:'string'},expectedHash:{type:'string'}},required:['path','content'],additionalProperties:false}}};



toolDefinitions.push(webToolDefinition,validateToolDefinition);


toolDefinitions.push(...sourceToolDefinitions);
export const editToolDefinition={type:'function',function:{name:'replace_in_file',description:'Ändra ett avgränsat stycke i en befintlig textfil utan att återgenerera hela filen. Läs först filens hash. oldText måste matcha exakt en gång. Samma sökvägsgräns och backup som write_file.',parameters:{type:'object',properties:{path:{type:'string'},oldText:{type:'string'},newText:{type:'string'},expectedHash:{type:'string'}},required:['path','oldText','newText','expectedHash'],additionalProperties:false}}};


