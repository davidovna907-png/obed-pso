import React,{useEffect,useState} from "react";
import type {ImageReport} from "./report-picture";
import {paper,printCanvas} from "./print-layout";

// One portrait A5 page with an embedded JPEG. Byte offsets must include the binary image.
export async function pdfFile(report:ImageReport){
 const canvas=printCanvas(report);
 const jpeg=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("JPEG")),"image/jpeg",.95));
 const {width:pageW,height:pageH,left,right,top,bottom}=paper;
 const scale=Math.min((pageW-left-right)/canvas.width,(pageH-top-bottom)/canvas.height);
 const w=canvas.width*scale,h=canvas.height*scale;
 const offsetY=bottom+Math.max(0,pageH-top-bottom-h)/2;
 const paint="q "+w.toFixed(2)+" 0 0 "+h.toFixed(2)+" "+left.toFixed(2)+" "+offsetY.toFixed(2)+" cm /Im Do Q\n";
 const parts:BlobPart[]=[],offsets=[0];let pos=0;
 function add(v:Blob|string){parts.push(v);pos+=typeof v==="string"?v.length:v.size;}
 function obj(n:number,body:string){offsets.push(pos);add(n+" 0 obj\n"+body+"\nendobj\n");}
 add("%PDF-1.4\n");obj(1,"<< /Type /Catalog /Pages 2 0 R >>");obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
 obj(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+pageW.toFixed(3)+" "+pageH.toFixed(3)+"] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>");
 offsets.push(pos);add("4 0 obj\n<< /Type /XObject /Subtype /Image /Width "+canvas.width+" /Height "+canvas.height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.size+" >>\nstream\n");add(jpeg);add("\nendstream\nendobj\n");
 obj(5,"<< /Length "+paint.length+" >>\nstream\n"+paint+"endstream");const xref=pos;
 add("xref\n0 6\n0000000000 65535 f\r\n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n\r\n").join("")+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 return new File(parts,report.filename.replace(/\.png$/,"_А5.pdf"),{type:"application/pdf"});
}
export function PrintPanel({report,close}:{report:ImageReport;close:()=>void}){
 const [file,setFile]=useState<File|null>(null),[url,setUrl]=useState(""),[msg,setMsg]=useState("");
 useEffect(()=>{let live=true,u="";pdfFile(report).then(f=>{if(live){setFile(f);u=URL.createObjectURL(f);setUrl(u);}}).catch(()=>{if(live)setMsg("PDF создать не удалось. Используйте системную печать.");});return()=>{live=false;if(u)URL.revokeObjectURL(u);};},[report]);
 async function share(){if(!file)return;try{await navigator.share({files:[file]});}catch(e){if((e as Error).name!=="AbortError")setMsg("Откройте PDF и выберите печать в его меню.");}}
 return <section className="pic-panel" role="dialog" aria-label="Печать отчёта"><div><h2>Печать отчёта</h2><button autoFocus onClick={close}>Закрыть</button></div><p>{report.title} · {report.period}</p><p>Формат А5, поле слева 15 мм. На iPhone откройте PDF, затем выберите «Поделиться» → «Напечатать». Если принтер предлагает А4, выберите А5.</p><div className="print-actions">{url&&<a className="save" href={url} target="_blank" rel="noopener">Открыть PDF А5</a>}{file&&navigator.canShare?.({files:[file]})&&<button onClick={share}>Поделиться PDF</button>}<button onClick={()=>window.print()}>Системная печать</button></div>{msg&&<p role="status">{msg}</p>}</section>;
}
