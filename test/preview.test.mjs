import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {dialogCalls,dialogRepairPrompt} from '../web/preview-check.js';
test('Preview upptäcker blockerad dialog i Hello world medan JavaScript faktiskt kör',()=>{
 const greeting={textContent:'Hej världen'};const button={};let dialogBlocked=false;
 const source=`document.addEventListener('DOMContentLoaded',()=>{const greeting=document.getElementById('greeting');const button=document.getElementById('changeGreeting');button.addEventListener('click',()=>{const newGreeting=prompt('Ny hälsning');if(newGreeting!==null)greeting.textContent=newGreeting;});});`;
 const document={addEventListener(event,callback){callback();},getElementById(id){return id==='greeting'?greeting:{addEventListener(event,callback){button.click=callback;}};}};
 vm.runInNewContext(source,{document,prompt(){dialogBlocked=true;return null;}});assert.equal(typeof button.click,'function');button.click();assert.equal(dialogBlocked,true);assert.equal(greeting.textContent,'Hej världen');assert.deepEqual(dialogCalls(source),['prompt']);assert.deepEqual(dialogCalls('window.alert("x"); confirm ("y"); prompt("z");'),['alert','confirm','prompt']);assert.deepEqual(dialogCalls('greeting.textContent = input.value;'),[]);assert.match(dialogRepairPrompt,/expectedHash/);
});
