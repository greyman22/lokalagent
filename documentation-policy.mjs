export function documentationValue(page,context){
 if(!context?.task)return {save:false};const task=String(context.task);const technicalTask=/app|kod|code|bygg|build|implement|projekt|webb|site|api|debug|fel|program|utveckl/i.test(task);
 const title=String(page.title||''),url=String(page.url||'');const text=String(page.text||'').slice(0,12000);
 const referenceUrl=/\/docs?(?:\/|\.)|\/reference(?:\/|$)|\/guide(?:\/|$)|\/manual(?:\/|$)|\/api-reference|developer\.|docs\.|readme|\.md(?:\?|$)/i.test(url);
 const technicalText=/API reference|parameters|return value|installation|syntax|```(?:js|ts|javascript|typescript|html|css|json)|addEventListener|showModal|npm (?:run|install)|configuration|dokumentation|handbok|reference/i.test(title+' '+text);
 if(!technicalTask||!referenceUrl||!technicalText||text.trim().length<150)return {save:false};
 return {save:true,category:'app-development',reason:'Automatiskt vald teknisk byggreferens: '+title.slice(0,180),selection:{automatic:true,rule:'technical-documentation-in-build-task',taskId:context.taskId||null}};
}
