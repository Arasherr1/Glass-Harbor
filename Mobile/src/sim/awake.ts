import type {Drone,State} from './state.ts';

export function awake(s:State,d:Drone){
  if(!d.hp)return false
  if(d.id===1||d.id===2)return s.lifted&&s.intel!=='talk'
  if(d.id===3)return !!s.intel&&(!s.cargo||d.ally)&&(!s.power||d.ally)
  if(d.id===19)return !!s.intel&&s.intel==='steal'&&!s.cargo
  if(d.id===4||d.id===5||d.id===20)return s.cargo&&!s.ending
  if(d.id>=30)return !!s.ending&&!s.complete
  if(d.id===25)return s.heat>=2&&!s.ending
  if(d.id===26)return s.heat>=3&&!s.ending
  if(d.id===27)return s.complete&&s.ending==='deliver'
  if(d.id===28)return s.complete&&s.ending==='free'
  return s.job
}
