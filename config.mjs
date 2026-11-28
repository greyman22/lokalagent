import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {parseEnv} from 'node:util';
export async function loadSecrets(directory,environment=process.env){
 try{const parsed=parseEnv(await readFile(path.join(directory,'.env'),'utf8'));for(const name of ['FIRECRAWL_API_KEY'])if(!environment[name]&&parsed[name])environment[name]=parsed[name];}catch(e){if(e.code!=='ENOENT')throw Error('Kunde inte läsa .env-konfigurationen.');}
 return {firecrawlConfigured:!!environment.FIRECRAWL_API_KEY};
}
export function redactSecrets(value){let text=String(value);for(const key of [process.env.FIRECRAWL_API_KEY].filter(Boolean))text=text.split(key).join('[REDACTED]');return text;}
