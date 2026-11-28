import {readFile,writeFile,mkdir,rename,realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
const first={id:'hello-world',name:'Hello world',path:'C:\\Users\\rw\\Documents\\LokalAgentProjekt\\HelloWorld'};
export class ProjectStore{
 constructor(directory,seed=first){this.directory=directory;this.seed=seed;this.data=null;}
 async load(){if(this.data)return this.data;try{this.data=JSON.parse(await readFile(path.join(this.directory,'projects.json'),'utf8'));if(!Array.isArray(this.data.projects))throw Error('Ogiltig projektlista.');}catch(e){if(e.code!=='ENOENT')throw e;this.data={selectedId:this.seed.id,projects:[this.seed]};await this.save();}return this.data;}
 async save(){await mkdir(this.directory,{recursive:true});const temp=path.join(this.directory,'projects-'+randomBytes(6).toString('hex')+'.tmp');await writeFile(temp,JSON.stringify(this.data,null,2),'utf8');await rename(temp,path.join(this.directory,'projects.json'));}
 async select(id){await this.load();const project=this.data.projects.find(p=>p.id===id);if(!project)throw Error('Projektet finns inte.');const root=await realpath(project.path);if(!(await stat(root)).isDirectory())throw Error('Projektmappen finns inte.');this.data.selectedId=id;await this.save();return {...project,path:root};}
 async add(name,folder){if(typeof name!=='string'||!name.trim()||name.length>80||typeof folder!=='string'||!path.isAbsolute(folder))throw Error('Ange namn och en befintlig mapps fullständiga sökväg.');const root=await realpath(folder);if(!(await stat(root)).isDirectory())throw Error('Välj en mapp.');await this.load();if(this.data.projects.some(p=>p.path.toLowerCase()===root.toLowerCase()))throw Error('Mappen finns redan i projektlistan.');const project={id:randomBytes(8).toString('hex'),name:name.trim(),path:root};this.data.projects.push(project);await this.save();return project;}
}
