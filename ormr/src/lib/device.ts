import {withCombined,type Intake,type QueuedIntakeEdit} from "./google-intake";
import type {Cell} from "./report";
export type Change=Omit<Cell,"revision">&{revision:number;token:string;shared?:boolean;baseTotal?:number|null};
export type State={migrated?:boolean;loadedDays?:Record<string,boolean>;cells:Record<string,Cell>;pending:Record<string,Change>;google?:Record<string,Intake>;googlePending?:Record<string,Record<number,QueuedIntakeEdit>>};
const empty=():State=>({cells:{},pending:{}});
export const key=(c:{day:string;metric:string})=>c.day+"/"+c.metric;
export function openStore(owner:string):Promise<IDBDatabase>{return new Promise((ok,fail)=>{
 const r=indexedDB.open("ormr-archive-"+owner,1);r.onupgradeneeded=()=>r.result.createObjectStore("journal");r.onerror=()=>fail(r.error);r.onsuccess=()=>ok(r.result);
});}
export function state(db:IDBDatabase,update?:(s:State)=>void):Promise<State>{return new Promise((ok,fail)=>{
 const tx=db.transaction("journal",update?"readwrite":"readonly"),store=tx.objectStore("journal"),r=store.get("archive");let s:State;
 r.onsuccess=()=>{s=r.result||empty();for(const row of Object.values(s.google??{}))if(row.values.length===16)row.values=withCombined(row.values);if(update){try{update(s);store.put(s,"archive");}catch(error){tx.abort();fail(error);}}};tx.oncomplete=()=>ok(s);tx.onabort=()=>fail(tx.error);
});}
export function merge(s:State,c:Cell){const k=key(c);if((s.cells[k]?.revision??0)<=c.revision)s.cells[k]=c;}
export function visible(s:State){const rows={...s.cells};for(const [k,p] of Object.entries(s.pending))rows[k]={...p,revision:p.revision};return rows;}

