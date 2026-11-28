import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server.mjs';

test('Preview med riktig HTTP-respons skickar alla headers innan kroppen och klarar saknad fil',async()=>{
 const base=await mkdtemp(path.join(os.tmpdir(),'la-http-preview-'));
 const root=path.join(base,'project');await mkdir(root);
 await writeFile(path.join(root,'index.html'),'<h1>Hello</h1><script src="app.js"></script>');
 await writeFile(path.join(root,'app.js'),'console.log("hello");');
 const server=createApp(root,{dataDir:path.join(base,'data'),seedProject:{id:'hello-world',name:'Hello world',path:root}});
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const html=await (await fetch(origin)).text();
  const token=html.match(/name="agent-token" content="([a-f0-9]+)"/)[1];
  const selected=await fetch(origin+'/api/projects/select',{method:'POST',headers:{'Content-Type':'application/json','x-agent-token':token,Origin:origin},body:JSON.stringify({id:'hello-world'})});
  assert.equal(selected.status,200);const {previewBase}=await selected.json();
  for(const file of ['index.html','app.js']){
   const response=await fetch(origin+previewBase+file);
   assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'*');
   assert.match(response.headers.get('content-security-policy'),/sandbox allow-scripts/);
   const content=await response.text();assert.match(content,/hello/i);
   if(file==='index.html')assert.match(content,/__agent_preview.js/);
  }
  assert.equal((await fetch(origin+previewBase+'missing.js')).status,404);
  assert.equal((await fetch(origin)).status,200);
 }finally{
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(base,{recursive:true,force:true});
 }
});
