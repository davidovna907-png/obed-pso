import {sections,validDate,today} from "./report";
// Historical Google Form payloads and saved corrections use these fixed column positions.
export const intakeMetrics = sections.flatMap(({id}) => [id, id + "_dynamics"]);
export type Intake={day:string;values:number[];corrected?:boolean};
export type QueuedIntakeEdit={value:number;expected?:number;token:string;received?:boolean};
export function parseIntake(input:unknown):Intake[]|null{
 if(!Array.isArray(input)||input.length<1||input.length>32)return null;
 const seen=new Set<string>();
 const end=today();
 for(const row of input){
  if(!row||Object.keys(row).sort().join(",")!=="day,values"||!validDate(row.day)||row.day<"2026-12-08"||row.day>end||seen.has(row.day)||!Array.isArray(row.values)||row.values.length!==intakeMetrics.length||row.values.some((n:unknown)=>typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>9999999))return null;
  seen.add(row.day);
 }
 return input;
}

// The original 16 import columns stay fixed. Corrections to combined totals
// occupy two independent positions and never change the source components.
export const editableMetrics=[...intakeMetrics,"neuro","heart"];
export function withCombined(v:number[],patch:Record<string,number>={}){
 return [...v.slice(0,16),patch[16]??v[16]??(v[0]+v[2]),patch[17]??v[17]??(v[12]+v[8])];
}
