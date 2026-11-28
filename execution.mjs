import {projectProfile} from './project-runner.mjs';
import {beginStep,finishStep} from './progress.mjs';
export class ExecutionContext{
 constructor({runner,diagnostics,previewBase,previewChecks=true}){Object.assign(this,{runner,diagnostics,previewBase,previewChecks});}
 async run(root,action,state,signal){const step=beginStep(state,{dev:'Startar projektets preview',test:'Kör projektets tester',build:'Bygger projektet',check:'Syntaxkontrollerar projektet'}[action]||'Kör projektkommando','process');try{const task=await this.runner.start(root,action,{base:await this.previewBase(root),wait:true,signal});finishStep(step,task.status==='failed'?task.error||task.output.slice(-1500):undefined);return {...task,output:task.output.slice(-12000)};}catch(e){finishStep(step,e.message);throw e;}}
 async check(root,state,signal){if(!this.previewChecks)return {verified:false,passed:false,errors:[],note:'Browserkontroll är inte aktiverad i denna testmiljö.'};const step=beginStep(state,'Laddar preview och fångar körfel','browser');try{const result=await this.diagnostics.check(root,state,signal);finishStep(step,result.verified&&!result.passed?'Preview rapporterade körfel.':undefined);return result;}catch(e){finishStep(step,e.message);throw e;}}
 async verify(root,state,signal){const profile=await projectProfile(root);const syntax=profile.vite?null:await this.run(root,'check',state,signal);const build=profile.scripts.build?await this.run(root,'build',state,signal):null;const test=await this.run(root,'test',state,signal);let preview=null;
  const {stat}=await import('node:fs/promises');const path=await import('node:path');let hasPage=false;try{hasPage=(await stat(path.join(root,'index.html'))).isFile();}catch{}
  if(hasPage){if(profile.vite){const dev=await this.run(root,'dev',state,signal);if(!dev.ready)return {passed:false,syntax,build,test,preview:{verified:false,errors:[{message:dev.error||dev.note||'Vite-start misslyckades.'}]}};}preview=await this.check(root,state,signal);}
  return {passed:[syntax,build,test].every(task=>!task||['passed','skipped'].includes(task.status))&&!(preview?.verified&&!preview.passed),syntax,build,test,preview};
 }
}
export const executionToolDefinitions=[
 ['run_project','Starta projektet eller kör dess fasta test/build/check-profil. Projektets skript körs med användarens rättigheter. Inga godtyckliga kommandon eller paketinstallationer.',{action:{type:'string',enum:['dev','test','build','check']}},['action']],
 ['read_processes','Läs projektets processstatus och de senaste felutskrifterna.',{},[]],
 ['check_preview','Ladda om preview i den öppna appfliken och fånga JavaScript-fel, konsolfel och misslyckade resurser. Saknad browserrapport är inte PASS.',{},[]],
 ['read_preview_errors','Läs tidigare körfel och konsolmeddelanden i projektets preview.',{},[]]
].map(([name,description,properties,required])=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}}));
