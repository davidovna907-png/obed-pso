import type {ImageReport} from "./report-picture";

const pt=(mm:number)=>mm*72/25.4;
// Portrait A5, including the left binding allowance.
export const paper={width:pt(148),height:pt(210),left:pt(15),right:pt(8),top:pt(8),bottom:pt(8)};

function wrap(c:CanvasRenderingContext2D,text:string,width:number){
 const result:string[]=[];let line="";
 for(const word of text.trim().split(/\s+/)){
  const next=line?line+" "+word:word;
  if(line&&c.measureText(next).width>width){result.push(line);line=word;}else line=next;
 }
 if(line)result.push(line);
 return result;
}

export function printCanvas(report:ImageReport){
 const wide=report.columns.length>1, width=paper.width-paper.left-paper.right;
 const first=wide?147:width-83, total=wide?32:83, count=report.columns.length;
 const column=(width-first-total)/Math.max(1,count-1);
 const centers=report.columns.map((_,i)=>i===count-1?width-total/2:first+column*(i+.5));
 const canvas=document.createElement("canvas"), c=canvas.getContext("2d");
 if(!c)throw Error("Не удалось создать макет");
 const dense=report.rows.length>13;
 const rowFont=dense?(wide?8.5:10):(wide?10:12), rowLine=dense?10.5:wide?12.5:14, dpi=3;
 c.font="bold "+rowFont+"px Arial"; // Measure the widest weight before fitting every row.
 const rows=report.rows.map(row=>({row,lines:wrap(c,row.label,first-14)}));
 const heights=rows.map(({lines})=>Math.max(dense?21:wide?36:40,lines.length*rowLine+(dense?4:10)));
 c.font="9px Arial";
 const notes=wrap(c,report.note,width-2);
 const tableY=62,headH=27, tableH=heights.reduce((a,b)=>a+b,0);
 const height=tableY+headH+tableH+14+11*notes.length;
 canvas.width=Math.ceil(width*dpi);canvas.height=Math.ceil(height*dpi);
 const ctx=c;
 c.scale(dpi,dpi);
 c.fillStyle="#fff";c.fillRect(0,0,canvas.width/dpi,canvas.height/dpi);
 c.fillStyle="#111";c.textBaseline="middle";c.textAlign="left";
 c.font="bold 16px Arial";c.fillText("ОРМР · "+report.title,0,17,width);
 c.font="12px Arial";c.fillText(report.period,0,41,width);
 c.fillStyle="#efefef";c.fillRect(0,tableY,width,headH);
 c.fillStyle="#111";c.font="bold "+(wide?9:10)+"px Arial";
 c.fillText("Отделение / показатель",7,tableY+headH/2,first-14);
 c.textAlign="center";
 report.columns.forEach((label,i)=>c.fillText(label,centers[i],tableY+headH/2,(i===count-1?total:column)-4));
 c.strokeStyle="#777";c.lineWidth=.45;
 let y=tableY+headH;
 function rule(x1:number,y1:number,x2:number,y2:number){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
 rule(0,y,width,y);
 rows.forEach(({row,lines},i)=>{
  const h=heights[i],b=i===0;
  c.fillStyle="#111";c.font=(b?"bold ":"")+rowFont+"px Arial";c.textAlign="left";
  lines.forEach((line,j)=>c.fillText(line,7,y+h/2+(j-(lines.length-1)/2)*rowLine,first-14));
  c.textAlign="center";
  row.values.forEach((value,j)=>c.fillText(value,centers[j],y+h/2,(j===count-1?total:column)-4));
  y+=h;rule(0,y,width,y);
 });
 c.strokeRect(.25,tableY+.25,width-.5,headH+tableH-.5);
 rule(first,tableY,first,y);
 for(let i=1;i<count;i++)rule(first+i*column,tableY,first+i*column,y);
 c.fillStyle="#222";c.textAlign="left";c.font="9px Arial";
 notes.forEach((line,i)=>c.fillText(line,0,y+15+i*11,width));
 return canvas;
}
