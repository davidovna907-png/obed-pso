import React,{useEffect,useState} from "react";
export type ImageReport={title:string;period:string;columns:string[];rows:{label:string;values:string[]}[];note:string;filename:string};
function lines(ctx:CanvasRenderingContext2D,text:string,width:number){
 const out:string[]=[];let line="";for(const word of text.split(" ")){let candidate=line?line+" "+word:word;if(line&&ctx.measureText(candidate).width>width){out.push(line);line=word;}else line=candidate;}out.push(line);return out;
}
export function reportCanvas(r:ImageReport){
 const weekly=r.columns.length>1,w=weekly?1650:900,pad=38,first=weekly?498:585,n=r.columns.length,col=(w-2*pad-first)/n;
 const canvas=document.createElement("canvas");const c=canvas.getContext("2d");if(!c)throw Error("Не удалось создать картинку");
 c.font="24px Arial";const heights=r.rows.map(row=>Math.max(67,lines(c,row.label,first-26).length*31+20));const top=225;
 c.font="21px Arial";
 const notes=lines(c,r.note,w-2*pad);
 canvas.width=w;canvas.height=top+heights.reduce((a,b)=>a+b,0)+Math.max(125,50+26*notes.length);
 c.fillStyle="#fff";c.fillRect(0,0,w,canvas.height);c.fillStyle="#074e49";c.fillRect(0,0,w,135);c.fillStyle="#fff";c.font="bold 39px Arial";c.fillText("ОРМР  ·  "+r.title,pad,65);c.font="24px Arial";c.fillText(r.period,pad,105);
 c.fillStyle="#e8f0f5";c.fillRect(pad,152,w-2*pad,top-152);c.fillStyle="#26475a";c.font="bold 22px Arial";c.fillText("Отделение / показатель",pad+12,197);
 c.textAlign="center";r.columns.forEach((h,i)=>c.fillText(h,pad+first+(i+.5)*col,197,col-8));let y=top;
 r.rows.forEach((row,i)=>{const h=heights[i];if(i===0||i%2===0){c.fillStyle=i===0?"#dcecf4":"#f5f8fa";c.fillRect(pad,y,w-2*pad,h);}c.fillStyle="#162f42";c.textAlign="left";c.font=(i===0?"bold ":"")+"24px Arial";const ll=lines(c,row.label,first-26);ll.forEach((t,j)=>c.fillText(t,pad+12,y+h/2-(ll.length-1)*15+8+j*31));
 c.textAlign="center";row.values.forEach((v,j)=>c.fillText(v,pad+first+(j+.5)*col,y+h/2+8,col-8));y+=h;c.fillStyle="#c6d6df";c.fillRect(pad,y,w-2*pad,1);});
 c.fillStyle="#3e5669";c.textAlign="left";c.font="21px Arial";notes.forEach((t,i)=>c.fillText(t,pad,y+39+26*i));
 return canvas;
}
export async function picture(r:ImageReport):Promise<File>{
 const canvas=reportCanvas(r);
 const blob=await new Promise<Blob>((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(Error("Ошибка PNG")),"image/png"));return new File([blob],r.filename,{type:"image/png"});
}
export function ImagePanel({file,onClose}:{file:File;onClose:()=>void}){
 const [url,setUrl]=useState(""),[msg,setMsg]=useState("");useEffect(()=>{const u=URL.createObjectURL(file);setUrl(u);return()=>URL.revokeObjectURL(u);},[file]);
 const can=typeof navigator.canShare==="function"&&navigator.canShare({files:[file]});
 async function send(){try{await navigator.share({files:[file]});}catch(e){if((e as Error).name!=="AbortError")setMsg("Отправка недоступна. Сохраните PNG и отправьте его из «Файлов».");}}
 return <section className="pic-panel" role="dialog" aria-label="Картинка отчёта"><div><h2>Картинка отчёта</h2><button onClick={onClose}>Закрыть</button></div>{url&&<img src={url} alt="Отчёт ОРМР в формате PNG"/>}<div>{can&&<button className="save" onClick={send}>Поделиться…</button>}<a className="print" href={url} download={file.name}>Сохранить PNG</a></div>{msg&&<p role="alert">{msg}</p>}</section>;
}
