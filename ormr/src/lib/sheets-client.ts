import {openStore,state,merge,key,type Change} from './device';
import {fields} from './daily-total';
import {editableMetrics} from './google-intake';
import {validDate,type Cell} from './report';
import {teamBase} from './team-client';

const storage='ormr-sheet-v2';
const expected='f5ec75da3d953bded2531e6cf906d0ad890789b756d63ad0cf482ec6913c9eef';
const metrics=fields.map(f=>f.id);
export const labels=['Юлия','Елена','Организатор'];
type Connection={deployment:string;member:number;secret:string;profile:string};
function parse(raw:string){
 const m=/^([a-zA-Z0-9_-]{25,180})\.([012])\.([a-f0-9]{64})$/.exec(raw);
 return m?{deployment:m[1],member:Number(m[2]),secret:m[3],profile:''}:null;
}
export function readLink(link:string){
 try{const url=new URL(link.trim());
  if(![teamBase+'open.html',teamBase].includes(url.origin+url.pathname))return null;
  return parse(new URLSearchParams(url.hash.slice(1)).get('connect')||'');
 }catch{return null;}
}
function stored(){
 try{
  const v=JSON.parse(localStorage.getItem(storage)||'null');
  if(v&&parse(v.deployment+'.'+v.member+'.'+v.secret)&&/^[a-f0-9]{64}$/.test(v.profile)&&labels[v.member])return v as Connection;
 }catch{}
 return null;
}
let current=stored();
export const connection=()=>current;
export function disconnect(){
 localStorage.removeItem(storage);
 location.replace('./?link=1');
}
async function hash(s:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
async function send(c:Connection,body:object){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),26000);
 try{
  const response=await fetch('https://script.google.com/macros/s/'+c.deployment+'/exec',{
    method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'follow',
    signal:controller.signal,body:JSON.stringify({...body,key:c.secret})
  });
  if(!response.ok)throw Error('network');
  const r=await response.json();
  if(r.error==='auth')throw Error('sheet-auth');
  if(!r.ok||r.member!==c.member)throw Error('network');
  return r;
 }finally{clearTimeout(timeout);}
}
async function migrate(c:Connection){
 const legacy=localStorage.getItem('ormr-team-v1-owner-'+c.member);
 if(c.member===2||!legacy||!/^[a-f0-9]{64}$/.test(legacy))return;
 const old=await openStore(legacy);
 let source;try{source=await state(old);}finally{old.close();}
 const db=await openStore(c.profile);
 try{await state(db,st=>{
   if(st.migrated)return;
   const copy=(p:Change)=>{
    if(!metrics.includes(p.metric)||st.pending[key(p)])return;
    st.pending[key(p)]={...p,shared:false,revision:0,baseTotal:null};
   };
   for(const p of Object.values(source.pending))copy(p);
   for(const [day,row] of Object.entries(source.googlePending??{}))
    for(const [i,p] of Object.entries(row))copy({day,metric:editableMetrics[Number(i)],value:p.value,revision:0,token:p.token});
   st.migrated=true;
 });}finally{db.close();}
}
export async function connect(c:Connection){
 const reply=await send(c,{action:'hello'});
 if(typeof reply.stamp!=='string'||await hash(reply.stamp)!==expected)throw Error('sheet-auth');
 const config={...c,profile:await hash('ormr-sheet-v2/'+reply.stamp+'/'+c.member+'/'+c.secret)};
 await migrate(config);
 localStorage.setItem(storage,JSON.stringify(config));
 current=config;
 if(location.pathname.endsWith('open.html')||location.search)history.replaceState(null,'','./');
}
export async function syncSheet(c:Connection,db:IDBDatabase,day:string){
 if(!navigator.onLine)throw Error('offline');
 const snapshot=await state(db);
 const attempts=Object.values(snapshot.pending).filter(p=>p.revision===(snapshot.cells[key(p)]?.revision??0)).slice(0,400);
 const changes=attempts.map(p=>({day:p.day,metric:p.metric,revision:p.revision,value:p.value,before:p.baseTotal??null}));
 const reply=await send(c,{action:'sync',day,changes});
 const allowed=new Set([day,...attempts.map(p=>p.day)]);
 if(!Array.isArray(reply.cells)||!Array.isArray(reply.days)||!reply.days.includes(day))throw Error('network');
 const server:Record<string,Cell>={};
 for(const v of reply.cells as Cell[]){
   if(!validDate(v.day)||c.member!==2&&!allowed.has(v.day)||!metrics.includes(v.metric)||
    !Number.isSafeInteger(v.revision)||v.revision<0||!(v.value===null||Number.isSafeInteger(v.value)&&v.value>=0&&v.value<=9999999)||server[key(v)])throw Error('network');
   server[key(v)]=v;
 }
 return state(db,st=>{
   for(const v of Object.values(server))merge(st,v);
   for(const day of allowed)(st.loadedDays??={})[day]=true;
   for(const p of attempts){
    const k=key(p),local=st.pending[k],remote=server[k];
    if(!local||!remote)continue;
    if(remote.value===p.value){
     if(local.token===p.token)delete st.pending[k];
     else if(local.revision===p.revision){local.revision=remote.revision;local.baseTotal=remote.value;}
    }else if(local.token===p.token&&local.revision===remote.revision)local.revision=-1;
   }
 });
}
