
import {isStoredMetric} from "../lib/daily-total";
import {useState} from "react";import {visible,type State} from "../lib/device";import {shift} from "../lib/report";import {startOf,move,tabs,type Mode} from "../lib/period";
const label=(s:string)=>s.split("-").reverse().join(".");
export default function History({s,open}:{s:State;open:(d:string,mode:Mode)=>void}){
 const [mode,setMode]=useState<Mode>("day"),items=new Map<string,string>();
 for(const [k,c] of Object.entries(visible(s))){const p=s.pending[k];if(!isStoredMetric(c.metric)||c.metric==="discharge"||c.value===null&&!p)continue;
 const reportDay=c.day;
 const d=startOf(mode,reportDay),status=p?(p.revision!==(s.cells[k]?.revision??0)?"Требуется сверка":"Ожидает отправки"):"В общем архиве";
 if(!items.has(d)||status==="Требуется сверка"||status==="Ожидает отправки"&&items.get(d)==="В общем архиве")items.set(d,status);}
 for(const day of Object.keys(s.google??{})){const d=startOf(mode,day);if(!items.has(d)||items.get(d)==="В общем архиве")items.set(d,"Отчёт из Google Формы");}
 return <section className="paper"><div className="paper-head"><h2>Архив отчётов</h2><div className="switch">{(Object.keys(tabs) as Mode[]).map(k=><button key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>{tabs[k]}</button>)}</div></div><div className="history">{items.size===0?<p>Здесь появятся сохранённые отчёты.</p>:[...items].sort(([a],[b])=>b.localeCompare(a)).map(([d,status])=><button key={d} onClick={()=>open(d,mode)}><b>{mode==="day"?label(d):label(d)+" – "+label(shift(move(mode,d,1),-1))}</b><span>{status}</span></button>)}</div></section>;
}
