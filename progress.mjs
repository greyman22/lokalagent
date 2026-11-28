export function beginStep(state,label,kind='work',detail){
 state.steps||=[];const step={id:state.steps.length+1,label,kind,status:'running',startedAt:new Date().toISOString(),...(detail?{detail}:{})};state.steps.push(step);state.current=label;return step;
}
export function finishStep(step,error){if(!step||step.status!=='running')return;step.finishedAt=new Date().toISOString();step.durationMs=Date.parse(step.finishedAt)-Date.parse(step.startedAt);step.status=error?'failed':'done';if(error)step.error=error;}
export function finishOpenSteps(state,error){for(const step of state.steps||[])finishStep(step,error);}
