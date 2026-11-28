const labels={technology:'Teknikval',command:'Körning/test',decision:'Designbeslut',preference:'Önskemål',goal:'Projektmål'};
const statuses={draft:'Utkast',pending:'Väntar',running:'Arbetar',pausing:'Paus begärd',paused:'Pausad',review:'Väntar på granskning',completed:'Klart',failed:'Misslyckat',interrupted:'Avbrutet'};
export function installProjectWorkspace({api,$,getProject,getModel,onStart,onRun}){
 let memory,plan,projectId,timer,loading=false;
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const button=(text,fn)=>{const b=el('button',text,'quiet-button');b.type='button';b.onclick=fn;return b;};
 const fail=e=>{$('workspace-status').textContent=e.message;};
 async function loadMemory(){if(!getProject())return;const id=getProject().id;const data=await api('/api/project-memory');if(getProject()?.id!==id)return;memory=data;renderMemory();}
 function renderMemory(){
  $('memory-detected').textContent='Upptäckt profil: '+JSON.stringify(memory.detected,null,2);
  const container=$('memory-entries');container.replaceChildren();
  for(const entry of memory.entries){const card=el('article',undefined,'learning-card');card.append(el('h3',(labels[entry.kind]||entry.kind)+' · '+(entry.status==='candidate'?'Modellförslag – ej bekräftat':'Bekräftat av dig')));
   const text=el('textarea');text.value=entry.text;text.maxLength=2000;text.rows=3;text.setAttribute('aria-label',labels[entry.kind]||entry.kind);
   const save=button(entry.status==='candidate'?'Bekräfta förslaget':'Spara ändring',async()=>{try{await api('/api/project-memory',{revision:memory.revision,id:entry.id,kind:entry.kind,text:text.value});await loadMemory();$('workspace-status').textContent='Projektminnet sparat.';}catch(e){fail(e);}});
   card.append(text,el('small','Källa: '+entry.source+(entry.runId?' · körning '+entry.runId:'')),save,button('Ta bort',async()=>{try{await api('/api/project-memory',{revision:memory.revision,id:entry.id,remove:true});await loadMemory();}catch(e){fail(e);}}));container.append(card);
  }
  if(!memory.entries.length)container.append(el('p','Inget projektminne ännu. Spara bestående önskemål här, eller granska förslag som agenten lämnar.'));
 }
 async function loadPlan(){if(!getProject()||loading)return;loading=true;const id=getProject().id;try{const data=await api('/api/plan');if(getProject()?.id!==id)return;if(!plan||data.revision!==plan.revision){plan=data;renderPlan();}}finally{loading=false;}}
 async function refresh(){clearTimeout(timer);try{if($('workspace-dialog').open)await loadPlan();}catch(e){fail(e);}timer=setTimeout(refresh,1500);}
 async function action(route,body){try{const result=await api(route,{...body,revision:plan?.revision});plan=null;await loadPlan();return result;}catch(e){fail(e);throw e;}}
 function renderPlan(){
  $('plan-state').textContent=(statuses[plan.status]||plan.status)+' · '+plan.items.filter(i=>i.status==='completed').length+'/'+plan.items.length+' moment bekräftade'+(plan.interruptedAt?' · tidigare körning avbröts vid omstart':'');
  $('plan-current-goal').textContent=plan.goal||'Ingen arbetsplan ännu.';
  const active=['running','pausing'].includes(plan.status)||plan.items.some(i=>i.status==='running');
  $('plan-start').disabled=!plan.items.length||['running','pausing','review','completed'].includes(plan.status);
  $('plan-start').textContent=plan.status==='paused'?'Fortsätt / försök igen':'Starta nästa moment';
  $('plan-pause').disabled=plan.status!=='running';
  $('plan-generate').disabled=active;$('plan-single').disabled=active;
  const container=$('plan-items');container.replaceChildren();
  for(const [index,item]of plan.items.entries()){
   const card=el('article',undefined,'learning-card');card.append(el('h3',(index+1)+'. '+item.title+' · '+(statuses[item.status]||item.status)));
   card.append(el('p',item.prompt));
   const list=el('ul');for(const criterion of item.criteria)list.append(el('li',criterion));card.append(list);
   if(item.error)card.append(el('p',item.error,'plan-error'));if(item.result){const details=el('details');details.append(el('summary','Agentens resultat – granska före godkännande'),el('p',item.result));card.append(details);}
   for(const attempt of item.attempts||[])card.append(button('Visa försök '+attempt.runId.slice(0,8)+(attempt.outcome?' · '+attempt.outcome:''),()=>onRun(attempt.runId)));
   if(item.status==='review'){
    const checks=item.criteria.map(text=>{const label=el('label',undefined,'option-row');const input=el('input');input.type='checkbox';label.append(input,document.createTextNode(text));card.append(label);return input;});
    card.append(el('p','Bekräfta det du faktiskt har granskat. Modellens slutrapport är inte ett bevis.'));
    card.append(button('Bekräfta färdigkriterierna',async()=>{try{await action('/api/plan/approve',{id:item.id,checked:checks.map(c=>c.checked)});}catch{}}));
    card.append(button('Behöver rättas',async()=>{try{await action('/api/plan/revise',{id:item.id});}catch{}}));
   }else if(!['running','completed'].includes(item.status)){
    const details=el('details');details.append(el('summary','Ändra riktning / redigera momentet'));
    const title=el('input');title.value=item.title;title.maxLength=160;title.setAttribute('aria-label','Rubrik');
    const prompt=el('textarea');prompt.value=item.prompt;prompt.maxLength=5000;prompt.rows=4;prompt.setAttribute('aria-label','Uppgift');
    const criteria=el('textarea');criteria.value=item.criteria.join('\n');criteria.rows=3;criteria.setAttribute('aria-label','Färdigkriterier, ett per rad');
    details.append(title,prompt,criteria,button('Spara återstående moment',async()=>{try{await action('/api/plan/edit',{id:item.id,title:title.value,prompt:prompt.value,criteria:criteria.value.split('\n').filter(s=>s.trim())});}catch{}}),button('Ta bort moment',async()=>{try{await action('/api/plan/edit',{id:item.id,remove:true});}catch{}}));card.append(details);
   }container.append(card);
  }
  $('plan-history').textContent=plan.history.length+' tidigare planversioner/ändringar finns sparade.';
 }
 $('open-workspace').onclick=async()=>{if(!getProject())return;$('workspace-status').textContent='';$('workspace-dialog').showModal();try{await loadMemory();await loadPlan();}catch(e){fail(e);}};
 $('close-workspace').onclick=()=>$('workspace-dialog').close();
 $('workspace-refresh').onclick=async()=>{try{plan=null;await loadMemory();await loadPlan();}catch(e){fail(e);}};
 $('memory-form').onsubmit=async e=>{e.preventDefault();try{await api('/api/project-memory',{revision:memory.revision,kind:$('memory-kind').value,text:$('memory-text').value});$('memory-text').value='';await loadMemory();$('workspace-status').textContent='Bekräftat projektminne sparat.';}catch(e){fail(e);}};
 $('plan-generate').onclick=async()=>{const b=$('plan-generate');b.disabled=true;$('workspace-status').textContent='Modellen tar fram ett planförslag. Inga projektfiler ändras.';try{await action('/api/plan/generate',{goal:$('plan-goal').value,model:getModel()});$('workspace-status').textContent='Planförslaget är sparat. Granska och ändra före start.';}catch{}finally{b.disabled=false;}};
 $('plan-single').onclick=async()=>{const goal=$('plan-goal').value;try{await action('/api/plan',{goal,items:[{title:goal.slice(0,100),prompt:goal,criteria:['Begärd funktion har granskats av användaren.']}]});}catch{}};
 $('plan-add-form').onsubmit=async e=>{e.preventDefault();try{await action('/api/plan/add',{title:$('plan-add-title').value,prompt:$('plan-add-prompt').value,criteria:$('plan-add-criteria').value.split('\n').filter(s=>s.trim())});$('plan-add-form').reset();}catch{}};
 $('plan-start').onclick=async()=>{try{await action('/api/plan/start',{model:getModel()});$('workspace-status').textContent='Arbetar med nästa moment. Stäng dialogen för att följa chatten; pauskontrollen finns kvar här.';onStart();}catch{}};
 $('plan-pause').onclick=async()=>{try{await action('/api/plan/pause',{});$('workspace-status').textContent='Paus begärd. Pågående modellanrop, verktyg eller verifiering får avslutas innan pausen träder i kraft.';}catch{}};
 $('check-model-vision').onclick=async()=>{$('model-vision-status').textContent='Kontrollerar Ollamas modellegenskaper…';try{const data=await api('/api/models/capabilities');$('model-vision-status').textContent=data.models.map(m=>m.name+': '+(m.vision===true?'deklarerat bildstöd':m.vision===false?'inget deklarerat bildstöd':'bildstöd okänt')).join('\n')+'\n'+data.note;}catch(e){$('model-vision-status').textContent='Kunde inte kontrollera bildstöd: '+e.message;}};
 refresh();return {changed(){projectId=getProject()?.id;memory=null;plan=null;if($('workspace-dialog').open){$('workspace-status').textContent='';Promise.all([loadMemory(),loadPlan()]).catch(fail);}}};
}
