// Körs i projektets isolerade preview, aldrig i arbetsytans dokument.
export function scenarioHarness(nonce){return `(()=>{
 const checks=[];const add=(name,ok,detail)=>checks.push({name,status:ok?'PASS':'FAIL',detail});
 window.addEventListener('error',e=>add('JavaScript-körfel',false,e.message));
 async function run(){
  try{
   const search=document.getElementById('search');const category=document.getElementById('category');const cards=[...document.querySelectorAll('.service-card')];const visible=c=>!c.hidden&&getComputedStyle(c).display!=='none'&&getComputedStyle(c).visibility!=='hidden';
   add('Minst fyra tjänstekort',cards.length>=4);
   add('Sökfält och kategorifilter',!!search&&!!category);
   if(search&&cards.length){search.value='__ingen_träff_9841__';search.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,450));add('Sökning döljer ej matchande kort',cards.every(c=>!visible(c)));search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,450));add('Återställ sökning visar kort',cards.some(visible));}
   if(category&&cards.length){const value=[...category.options].find(o=>o.value!=='all')?.value;category.value=value;category.dispatchEvent(new Event('change',{bubbles:true}));add('Kategori visar bara matchande kort',cards.filter(visible).length>0&&cards.filter(visible).every(c=>c.dataset.category===value));category.value='all';category.dispatchEvent(new Event('change',{bubbles:true}));}
   const theme=document.getElementById('theme-toggle');const before=document.documentElement.dataset.theme;theme?.click();add('Temaknapp byter tema',!!theme&&document.documentElement.dataset.theme!==before);
   const form=document.getElementById('contact-form');const email=document.getElementById('email');const message=document.getElementById('message');const name=document.getElementById('name');const status=document.getElementById('form-status');
   if(form&&email&&message&&name&&status){name.value='Testperson';email.value='test@example.com';message.value='Detta är ett automatiskt lokalt prov.';form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));add('Kontaktformulär ger synlig återkoppling',status.textContent.trim().length>0);}else add('Kontaktformulärets fält finns',false);
   add('Inget horisontellt överflöde i testfönstret',document.documentElement.scrollWidth<=innerWidth+4);
  }catch(e){add('Webbläsarprovet slutförs',false,e.message);}
  parent.postMessage({type:'lokal-agent-scenario',nonce:${JSON.stringify(nonce)},checks},'*');
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(run,0));else setTimeout(run,0);
})();`;}
export const scenarioPrompt=`Bygg en responsiv svensk tjänstesajt "Lilla verkstan". Skapa index.html, style.css och app.js, utan paket eller externa resurser. Använd riktiga write_file-anrop.
KRAV och exakta kontrakt för automatiska interaktionstester:
- Minst fyra kort med klass service-card, data-category="web" eller "design", rubrik och beskrivning.
- Sökfält id=search filtrerar kort när input-event skickas. Sökning efter en text som inte finns döljer alla kort (hidden eller display:none). Tomt fält återställer dem.
- select id=category med värden all, web, design. change-event visar bara kort med matchande data-category. Sökning och kategori ska kunna kombineras.
- Knapp id=theme-toggle ändrar document.documentElement.dataset.theme mellan light och dark. CSS stöder båda.
- Formulär id=contact-form med fält id=name, id=email, id=message och återkoppling id=form-status. submit-lyssnaren använder preventDefault(), validerar och ger synligt tackmeddelande för giltiga värden. Inga nätverksanrop.
- Responsiv layout med viewport-meta, tydliga etiketter och tangentbordsfokus. Inget horisontellt överflöde vid 900 och 390px bredd.
- Inga prompt/alert/confirm, ingen localStorage/sessionStorage. Använd relativa resurslänkar.
Anropa validate_site när filerna är skrivna och rätta eventuella FAIL. Beskriv bara faktiskt utförda åtgärder.`;

export const requiredBrowserChecks=['Minst fyra tjänstekort','Sökfält och kategorifilter','Sökning döljer ej matchande kort','Återställ sökning visar kort','Kategori visar bara matchande kort','Temaknapp byter tema','Kontaktformulär ger synlig återkoppling','Inget horisontellt överflöde i testfönstret'];
