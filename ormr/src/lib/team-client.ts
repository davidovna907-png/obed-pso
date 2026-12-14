export const teamMode=location.pathname.startsWith("/obed-pso/ormr/");
export const teamBase="https://davidovna907-png.github.io/obed-pso/ormr/";
export const mainBase="https://ormr-zhurnal-gkb8.attentivechip64.chatgpt.site";
export const names=["Юлия","Елена"];
const storageKey="ormr-team-v1";

export function staffLink(text:string){
  try{
    const url=new URL(text.trim());
    if(url.origin+url.pathname!==teamBase+"enter.html")return null;
    const m=/^#staff=([01])\.([a-f0-9]{64})$/.exec(url.hash);
    if(m)return {member:Number(m[1]),key:m[2]};
  }catch{}
  return null;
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
  localStorage.removeItem("ormr-owner");
  localStorage.removeItem("ormr-role");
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
export async function prepareTeam(key:string,member:number,individual=false){
  if(!/^[a-f0-9]{64}$/.test(key)||!names[member])throw Error("link");
  const person=await hash("ormr-team:"+member+":"+key);

  const owner=await hash(person);
  if(individual){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try{
      const r=await teamRequest("/api/archive?profile=1",{signal:controller.signal},key,member,true);
      if(r.status===401)throw Error("auth");
      if(!r.ok)throw Error("network");
      const session=await r.json();
      if(session.owner!==owner||session.role!=="staff")throw Error("auth");
    }finally{clearTimeout(timer);}
  }
  personal=individual;
  localStorage.setItem(storageKey+"-access",personal?"personal":"legacy");
  localStorage.setItem(storageKey,key);
  localStorage.setItem(storageKey+"-member",String(member));
  localStorage.setItem(storageKey+"-owner-"+member,owner);
  localStorage.setItem("ormr-owner",owner);
  localStorage.setItem("ormr-role","staff");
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
