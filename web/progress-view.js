export function durationText(ms=0){const seconds=Math.max(0,Math.floor(ms/1000));return seconds<60?`${seconds} s`:`${Math.floor(seconds/60)} min ${seconds%60} s`;}
export function workSummary(run,now=Date.now()){
 const elapsed=run.running?now-Date.parse(run.startedAt||new Date(now).toISOString()):run.durationMs||0;
 const files=new Set(run.changedFiles||[]).size;
 const outcome=run.running?'running':run.outcome||(run.error?'failed':'completed');
 const title=outcome==='running'?'Arbetar med din fråga':outcome==='stopped'?'Stoppat':outcome==='failed'?'Kunde inte slutföra frågan':'Klart';
 return {outcome,title,duration:durationText(elapsed),count:(run.steps||[]).length,files,label:`${title} · ${durationText(elapsed)}${files?` · ${files} filer sparade`:''}`};
}
