import {test} from 'node:test';
import {Readable} from 'node:stream';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server.mjs';
test('Verklig filåtkomst, skrivtest, mappgräns och skydd för lokala API-anrop',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'lokal-agent-'));
 const root=path.join(base,'workspace');await (await import('node:fs/promises')).mkdir(root);
 await writeFile(path.join(root,'hello.txt'),'Hej från fil');await writeFile(path.join(base,'outside.txt'),'privat');
 const server=createApp(root);
 const fetch=(url,options={})=>new Promise(resolve=>{const req=Readable.from(options.body?[Buffer.from(options.body)]:[]);req.url=new URL(url).pathname+new URL(url).search;req.method=options.method||'GET';req.headers=Object.fromEntries(Object.entries({host:'127.0.0.1:3210',...options.headers}).map(([k,v])=>[k.toLowerCase(),v]));req.socket={localPort:3210};let status=200;server.emit('request',req,{setHeader(){},writeHead(code){status=code;},end(text){resolve({status,text:async()=>text,json:async()=>JSON.parse(text)});}});});
 const url='http://127.0.0.1:3210';
 try {
 const html=await (await fetch(url)).text();const token=html.match(/name="agent-token" content="([a-f0-9]+)"/)[1];
 const headers={'X-Agent-Token':token};
 assert.equal((await fetch(url+'/api/files')).status,403);
 assert.equal((await fetch(url+'/api/files',{headers:{...headers,Origin:'https://example.com'}})).status,403);
 const listing=await (await fetch(url+'/api/files',{headers})).json();assert.equal(listing.entries[0].name,'hello.txt');
 const file=await (await fetch(url+'/api/read?path=hello.txt',{headers})).json();assert.equal(file.text,'Hej från fil');
 assert.equal((await fetch(url+'/api/read?path=../outside.txt',{headers})).status,400);
 const written=await (await fetch(url+'/api/write-test',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'})).json();
 assert.match(await readFile(path.join(root,written.file),'utf8'),/skrivtest lyckades/);
 assert.equal((await readdir(root)).length,2);
 } finally {server.close();await rm(base,{recursive:true,force:true});}
});

