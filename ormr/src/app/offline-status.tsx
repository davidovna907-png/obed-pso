import {teamMode} from "../lib/team-client";
import {useCallback,useEffect,useRef,useState} from "react";
const delay=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
function probe(worker:ServiceWorker,ms=1200):Promise<boolean>{
 return new Promise(done=>{const channel=new MessageChannel();const finish=(value:boolean)=>{clearTimeout(timer);channel.port1.close();done(value);};const timer=setTimeout(()=>finish(false),ms);channel.port1.onmessage=e=>finish(e.data==="journal-offline-ready-v9");try{worker.postMessage("journal-offline-probe-v9",[channel.port2]);}catch{finish(false);}});
}
export default function OfflineStatus({ready}:{ready:boolean}){
 const [message,setMessage]=useState("Подготовка к работе без интернета…"),[retry,setRetry]=useState(false);
 const running=useRef(false);
 const prepare=useCallback(async()=>{
  if(running.current)return;running.current=true;setRetry(false);setMessage("Подготовка к работе без интернета…");
  try{
   if(!("serviceWorker" in navigator))throw Error("В этом режиме браузер не поддерживает автономный запуск. Откройте журнал по значку на экране «Домой».");
   const sw=navigator.serviceWorker;
   if(sw.controller&&(!teamMode||sw.controller.scriptURL===new URL("./sw.js",location.href).href)&&await probe(sw.controller)){if(navigator.onLine)void sw.getRegistration().then(r=>r?.update()).catch(()=>{});setMessage("Готов к работе без интернета");return;}
   if(!navigator.onLine)throw Error("Для подготовки автономного запуска подключитесь к интернету.");
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{
    await Promise.race([sw.register(teamMode?"./sw.js":"/journal-worker.js",{scope:teamMode?"./":"/",updateViaCache:"none"}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Не удалось загрузить журнал на устройство за 15 секунд.")),15000);})]);
   }finally{clearTimeout(timer);}
   for(let i=0;i<30;i++){const worker=sw.controller;if(worker&&await probe(worker)){setMessage("Готов к работе без интернета");return;}await delay(350);}
   throw Error("Подготовка не завершилась. Оставьте приложение открытым и повторите.");
  }catch(e){const err=e as Error;setMessage(err.name==="SecurityError"||err.name==="TypeError"?"Автономный запуск не подготовлен. Проверьте интернет и нажмите «Подготовить офлайн».":err.message);setRetry(true);}
  finally{running.current=false;}
 },[]);
 useEffect(()=>{if(ready)void prepare();},[ready,prepare]);
 return <div className="offline-line"><span>{ready?message:"Для первого запуска войдите в журнал с интернетом."}</span>{retry&&<button className="small-button" onClick={prepare}>Подготовить офлайн</button>}</div>;
}
