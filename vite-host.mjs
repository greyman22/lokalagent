import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=process.argv[2],base=process.argv[3],port=Number(process.argv[4]);
if(!path.isAbsolute(root)||!base?.startsWith('/preview/')||!Number.isInteger(port)||port<1024||port>65535)throw Error('Ogiltig Vite-startkonfiguration.');
const require=createRequire(path.join(root,'package.json'));const imported=await import(pathToFileURL(require.resolve('vite')).href);const createServer=imported.createServer||imported.default?.createServer;
if(!createServer)throw Error('Den installerade Vite-versionen saknar createServer.');
const server=await createServer({root,base,server:{host:'127.0.0.1',port,strictPort:true,hmr:false,open:false,cors:{origin:'*'}}});await server.listen();console.log('Vite startad på 127.0.0.1:'+port+' med projektets konfiguration. HMR avstängt; preview laddas om av agenten.');
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await server.close();process.exit(0);});
