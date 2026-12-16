export const sections = [
  { id: "primary", label: "ПСО" },
  { id: "icu2", label: "ОРИТ-2" },
  { id: "septic", label: "ОРИТ-1 · Гнойная" },
  { id: "clean", label: "ОРИТ-1 · Чистая" },
  { id: "karo", label: "КАРО" },
  { id: "trauma", label: "Травматология" },
  { id: "cardio", label: "КО-2 (ОКС)" },
  { id: "consult", label: "Консультации" },
] as const;
export const shift = (day:string, delta:number) => new Date(Date.parse(day+"T12:00:00Z")+delta*86400000).toISOString().slice(0,10);
export const friday = (day:string) => shift(day,-((new Date(day+"T12:00:00Z").getUTCDay()+2)%7));
export const validDate = (day:unknown):day is string => typeof day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day+"T12:00:00Z")) && shift(day,0)===day;
export function today(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Yekaterinburg",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
export type Cell = {day:string;metric:string;value:number|null;revision:number;units?:string|null};
export function weekSum(values:(number|null|undefined)[]){const filled=values.filter((v):v is number=>typeof v==="number");return filled.length?filled.reduce((a,b)=>a+b,0):null;}
