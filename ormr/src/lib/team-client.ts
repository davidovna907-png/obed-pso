import {openStore,draftOnly,state} from "./device";
export const teamMode=location.pathname.startsWith("/obed-pso/ormr/");
export const teamBase="https://davidovna907-png.github.io/obed-pso/ormr/";
export const mainBase="https://ormr-zhurnal-gkb8.attentivechip64.chatgpt.site";
export const names=["Юлия","Елена"];
const storageKey="ormr-team-v1";
export const direct=location.origin===mainBase;
// A separate entry path avoids earlier installed versions serving cached login HTML.
export const phoneEntry=location.origin+location.pathname===teamBase+"phone.html";
export const directBase=mainBase+"/obed-pso/ormr/";
export const roleKey=direct?"ormr-direct-role":"ormr-role";
export const ownerKey=direct?"ormr-direct-owner":"ormr-owner";

export function staffLink(text:string){
  try{
    const url=new URL(text.trim());
    if(![teamBase+"enter.html",teamBase+"phone.html",directBase,directBase+"enter.html"].includes(url.origin+url.pathname))return null;
    const m=/^#staff=([01])\.([a-f0-9]{64})(?:&card=([a-zA-Z0-9_-]{45,580}))?$/.exec(url.hash);
    if(m)return {member:Number(m[1]),key:m[2],card:m[3]};
  }catch{}
  return null;
}
// A private invitation can carry a sealed address card in the URL fragment.
 // Store it only for this browser and only for the corresponding staff member.
export function rememberCard(link:NonNullable<ReturnType<typeof staffLink>>){
 if(link.card)localStorage.setItem(storageKey+"-card-"+link.member,link.card);
}
export function readCard(member:number){
 return localStorage.getItem(storageKey+"-card-"+member)||"";
}
let provisional=teamMode&&localStorage.getItem(storageKey+"-draft")==="1";
export const draftMode=()=>provisional;
export function verified(){
 provisional=false;
 localStorage.removeItem(storageKey+"-draft");
}
let personal=teamMode&&localStorage.getItem(storageKey+"-access")==="personal";
export const personalMode=()=>personal;

export function keyFrom(text:string){
  try{
    const url=new URL(text.trim());
    if(url.origin+url.pathname!==teamBase)return "";
    const value=new URLSearchParams(url.hash.slice(1)).get("team")??"";
    return /^[a-f0-9]{64}$/.test(value)?value:"";
  }catch{return "";}
}
let activeMember=teamMode?Number(localStorage.getItem(storageKey+"-member")??"-1"):-1;
let activeKey=teamMode?localStorage.getItem(storageKey)||"":"";
export function selectedMember(){
  return activeMember;
}
export function currentKey(){
  return activeKey;
}
export function leaveTeam(){
  localStorage.removeItem(storageKey+"-member");
  verified();
  localStorage.removeItem(ownerKey);
  localStorage.removeItem(roleKey);
  location.replace("./");
}
export function clearTeam(){
  localStorage.removeItem(storageKey);
  localStorage.removeItem(storageKey+"-access");
  leaveTeam();
}

async function hash(input:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
}
export function deviceProfile(){
  return localStorage.getItem(storageKey+"-owner-"+activeMember);
}
export async function prepareTeam(key:string,member:number,individual=false,draft=false){
  if(!/^[a-f0-9]{64}$/.test(key)||!names[member])throw Error("link");
  const person=await hash("ormr-team:"+member+":"+key);

  const owner=await hash(person);
  if(individual&&!draft){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4600);
    try{
      const r=await teamRequest("/api/archive?profile=1",{signal:controller.signal},key,member,true)
        .catch(()=>{throw Error("unreachable");});
      if((r.status===401||r.status===403)&&r.headers.get("content-type")?.includes("application/json"))throw Error("auth");
      if(r.status===403||r.status>=500||!r.headers.get("content-type")?.includes("application/json"))throw Error("unreachable");
      if(!r.ok)throw Error("network");
      const session=await r.json();
      if(session.owner!==owner||session.role!=="staff")throw Error("auth");
    }finally{clearTimeout(timer);}
  }
  if(individual){
    const db=await openStore(owner).catch(()=>{throw Error("storage")});
    try{
      draftOnly(db,draft);
      await state(db,()=>{});
    }finally{db.close();}
  }
  provisional=draft;
  localStorage.setItem(storageKey+"-draft",draft?"1":"0");
  personal=individual;
  localStorage.setItem(storageKey+"-access",personal?"personal":"legacy");
  localStorage.setItem(storageKey,key);
  localStorage.setItem(storageKey+"-member",String(member));
  localStorage.setItem(storageKey+"-owner-"+member,owner);
  localStorage.setItem(ownerKey,owner);
  localStorage.setItem(roleKey,draft?"draft":"staff");
  activeMember=member;activeKey=key;
  return owner;
}

export function journalFetch(path:string,opts:RequestInit){
  if(!teamMode)return fetch(path,opts);
  return teamRequest(path,opts,currentKey(),selectedMember(),personal);
}
function teamRequest(path:string,opts:RequestInit,key:string,person:number,individual:boolean){
  const headers=new Headers(opts.headers);
  return fetch(mainBase+"/api/team",{
    method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"text/plain;charset=UTF-8"},signal:opts.signal,
    body:JSON.stringify({
      path,method:opts.method??"GET",profile:headers.get("x-profile"),
      key,person,access:individual?"personal":undefined,body:opts.body?JSON.parse(String(opts.body)):undefined
    })
  });
}
