import {friday,shift} from "./report";
export const tabs={day:"За день",week:"За неделю",month:"За месяц",half:"За 6 мес.",year:"За год"} as const;
export type Mode=keyof typeof tabs;
export const titles:Record<Mode,string>={day:"Ежедневный отчёт",week:"Недельный отчёт",month:"Месячный отчёт",half:"Полугодовой отчёт",year:"Годовой отчёт"};
function months(day:string,offset:number){
 const date=new Date(day+"T12:00:00Z");date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()+offset);
 return date.toISOString().slice(0,10);
}
export function startOf(mode:Mode,day:string){
 switch(mode){
  case "day": return day;
  case "week": return friday(day);
  case "month": return day.slice(0,7)+"-01";
  case "half": return day.slice(0,4)+(day.slice(5,7)<"07"?"-01-01":"-07-01");
  case "year": return day.slice(0,4)+"-01-01";
 }
}
export function move(mode:Mode,day:string,offset:number){
 if(mode==="day"||mode==="week")return shift(day,(mode==="day"?1:7)*offset);
 return months(startOf(mode,day),offset*({month:1,half:6,year:12}[mode]));
}
export function periodDays(mode:Mode,start:string){
 const end=move(mode,start,1),days:string[]=[];
 for(let d=start;d<end;d=shift(d,1))days.push(d);
 return days;
}

// Отчёт за выходные разрешено внести в понедельник. Даты не переносим.
export function isWeekend(day:string){
 const weekday=new Date(day+"T12:00:00Z").getUTCDay();
 return weekday===0||weekday===6;
}
export function dayHint(day:string){
 if(isWeekend(day))return "Выходной. Можно оставить нули и учесть поступления в понедельник.";
 return new Date(day+"T12:00:00Z").getUTCDay()===1
   ?"Включите в понедельник только те цифры, которые ещё не учтены за выходные.":"";
}
export function needsCompletion(day:string,entry:{entered:boolean;missing:unknown[];values:Record<string,number|null>}){
 return entry.entered&&entry.missing.length>0&&(!isWeekend(day)||Object.values(entry.values).some(v=>v!==null&&v>0));
}
