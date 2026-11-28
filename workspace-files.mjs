import {realpath,lstat,mkdir,open,rename,readFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
export const hash=text=>createHash('sha256').update(text).digest('hex');
export async function writeProjectFile(root,args,{backupDir,changes}={}){
 if(typeof args.path!=='string'||!args.path||path.isAbsolute(args.path)||args.path.length>500)throw Error('Ange en relativ filsökväg.');
 const parts=args.path.split(/[\\/]/);
 if(parts.some(p=>!p||p==='.'||p==='..'||p.startsWith('.')||/[<>:"|?*\x00-\x1f]/.test(p)||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))||parts.some(p=>['runtime','models','node_modules','.git'].includes(p.toLowerCase())))throw Error('Sökvägen är inte tillåten.');
 if(/\.(exe|dll|cmd|bat|ps1|msi|com|scr|lnk)$/i.test(args.path))throw Error('Den filtypen stöds inte av skrivarverktyget.');
 if(typeof args.content!=='string'||Buffer.byteLength(args.content)>128*1024||args.content.includes('\0'))throw Error('Innehållet måste vara text på högst 128 kB.');
 const base=await realpath(root);let parent=base;
 for(const part of parts.slice(0,-1)){parent=path.join(parent,part);try{await mkdir(parent);}catch(e){if(e.code!=='EEXIST')throw e;}const info=await lstat(parent);if(!info.isDirectory()||info.isSymbolicLink())throw Error('Länkar får inte användas vid skrivning.');const actual=await realpath(parent);const rel=path.relative(base,actual);if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('Utanför projektmappen.');}
 const target=path.join(parent,parts.at(-1));let exists=false,old;
 try{const info=await lstat(target);if(!info.isFile()||info.isSymbolicLink()||info.nlink>1)throw Error('Målet måste vara en vanlig fil utan länkar.');if(info.size>128*1024)throw Error('Befintlig fil är för stor för redigering.');exists=true;old=await readFile(target);if(args.expectedHash!==hash(old))throw Error('Läs filen med read_file och skicka dess hash som expectedHash innan du ändrar den.');}catch(e){if(e.code!=='ENOENT')throw e;}
 const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(6).toString('hex');let backup;
 if(exists){if(!backupDir)throw Error('Säkerhetskopiering saknas.');await mkdir(backupDir,{recursive:true});backup=path.join(backupDir,id+'.bak');const handle=await open(backup,'wx');try{await handle.writeFile(old);}finally{await handle.close();}}
 const change=await changes?.prepare({path:parts.join('/'),before:exists?old.toString('utf8'):null,after:args.content});
 if(!exists){const handle=await open(target,'wx');try{await handle.writeFile(args.content,'utf8');}finally{await handle.close();}}
 else{const temporary=path.join(parent,'lokal-agent-save-'+id+'.tmp');try{const handle=await open(temporary,'wx');try{await handle.writeFile(args.content,'utf8');}finally{await handle.close();}const current=await lstat(target);if(current.isSymbolicLink()||hash(await readFile(target))!==args.expectedHash)throw Error('Filen ändrades under sparningen. Läs den igen.');await rename(temporary,target);}finally{await unlink(temporary).catch(()=>{});}}
 if(changes)await changes.commit(change);
 return {path:parts.join('/'),action:exists?'updated':'created',bytes:Buffer.byteLength(args.content),hash:hash(args.content),...(backup?{backup}:{})};
}

