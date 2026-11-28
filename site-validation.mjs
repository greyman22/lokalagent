import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

import {dialogCalls,scriptCode} from './web/preview-check.js';
export async function validateSite(root){
 const {createTools}=await import('./tools.mjs');const tools=createTools(root);const checks=[];const add=(name,pass,detail)=>checks.push({name,status:pass?'PASS':'FAIL',detail});let html;
 try{html=await readFile(await tools.resolve('index.html'),'utf8');add('index.html finns',true);}catch(e){add('index.html finns',false,e.message);return {checks,passed:false};}
 const refs=[...html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]);
 const scripts=[...html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map((match,i)=>({file:'inline-'+(i+1),text:match[1]}));for(const reference of refs){if(reference.startsWith('#')||reference.startsWith('data:')||reference.startsWith('mailto:'))continue;if(/^https?:|^\/\//i.test(reference)){add('Resurs fungerar offline: '+reference,false,'Externa resurser blockeras i preview.');continue;}
  const file=reference.split(/[?#]/)[0];if(!file)continue;try{const target=await tools.resolve(file);if(!(await stat(target)).isFile())throw Error('Ingen vanlig fil');add('Resurs: '+file,true);if(/\.js$/i.test(file))scripts.push({file,text:await readFile(target,'utf8')});}catch(e){add('Resurs: '+file,false,e.message);}}
 for(const script of scripts){try{new vm.Script(script.text,{filename:script.file});add('JavaScript-syntax: '+script.file,true);}catch(e){add('JavaScript-syntax: '+script.file,false,e.message);}
 add('Inga blockerade dialoger: '+script.file,dialogCalls(script.text).length===0,dialogCalls(script.text).join(', '));
 add('Ingen otillgänglig lagring: '+script.file,!/\b(localStorage|sessionStorage)\b/.test(scriptCode(script.text)),'Lagring i isolerad preview stöds inte.');}
 add('Mobil viewport',/<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(html));
 return {checks,passed:checks.every(c=>c.status==='PASS'),note:'Statisk granskning. Interaktion kräver webbläsarprovet.'};
}
export const validateToolDefinition={type:'function',function:{name:'validate_site',description:'Kontrollera index.html, lokala resurser, JavaScript-syntax och vanliga preview-problem. Statisk kontroll utan att köra projektkod. Åtgärda FAIL före avslut.',parameters:{type:'object',properties:{},additionalProperties:false}}};


