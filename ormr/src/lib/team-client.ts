export const teamMode=location.pathname.startsWith("/obed-pso/ormr/");
export const teamBase="https://davidovna907-png.github.io/obed-pso/ormr/";
export const mainBase="https://ormr-zhurnal-gkb8.attentivechip64.chatgpt.site";
export const names=["Юлия","Елена"];
const storageKey="ormr-team-v1";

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
  leaveTeam();
}

async function hash(input:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("");
}
export function deviceProfile(){
  return localStorage.getItem(storageKey+"-owner-"+activeMember);
}
export async function prepareTeam(key:string,member:number){
  if(!/^[a-f0-9]{64}$/.test(key)||!names[member])throw Error("link");
  const person=await hash("ormr-team:"+member+":"+key);
  // До первой синхронизации доступна только локальная запись этого устройства.
  const owner=await hash(person);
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
  const headers=new Headers(opts.headers);
  return fetch(mainBase+"/api/team",{
    method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    headers:{"Content-Type":"text/plain;charset=UTF-8"},signal:opts.signal,
    body:JSON.stringify({
      path,method:opts.method??"GET",profile:headers.get("x-profile"),
      key:currentKey(),person:selectedMember(),body:opts.body?JSON.parse(String(opts.body)):undefined
    })
  });
}
