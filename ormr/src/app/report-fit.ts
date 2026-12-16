import {useLayoutEffect,useRef} from "react";

// Reserve the real height of the toolbar, notices and footer, including both
// safe areas. Let the page scroll normally at high zoom or with a keyboard.
export function useReportFit(active:boolean){
 const layout=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const root=layout.current;
  if(!active||!root)return;
  const viewport=window.visualViewport;
  let frame=0;
  function fit(){
   if(!root||window.matchMedia("print").matches)return;
   const body=root.querySelector(".report-card tbody");
   if(!body)return;
   const rows=Array.from(body.querySelectorAll("tr:not(.unit-heading):not(.unit-review)"));
   if(!rows.length)return;
   // Ignore pinch zoom and don't squeeze the controls under an open keyboard.
   const height=viewport&&viewport.scale===1&&viewport.height>innerHeight*.76
    ?Math.min(innerHeight,viewport.height):innerHeight;
   for(const [size,minimum] of [["normal",39],["compact",34],["tight",30],["small",26],["folded",26],["minimal",0]] as const){
    root.dataset.size=size;
    const used=root.getBoundingClientRect().bottom+scrollY-rows.reduce((n,tr)=>n+tr.getBoundingClientRect().height,0);
    let line=Math.min(62,Math.floor((height-used-2)/rows.length));
    if(line<minimum)continue;
    // Multi-line names can make some rows taller than the CSS minimum.
    for(let pass=0;pass<3;pass++){
     root.style.setProperty("--row",Math.max(25,line)+"px");
     const excess=root.getBoundingClientRect().bottom+scrollY-height+1;
     if(excess<=0)return;
     if(line<=minimum||line<=25)break;
     line=Math.max(minimum,line-Math.ceil(excess/rows.length));
    }
   }
  }
  function schedule(){
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(fit);
  }
  fit();
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  const report=root.querySelector(".report-card");
  if(report)observer.observe(report);
  window.addEventListener("resize",schedule);
  viewport?.addEventListener("resize",schedule);
  return ()=>{
   observer.disconnect();
   cancelAnimationFrame(frame);
   window.removeEventListener("resize",schedule);
   viewport?.removeEventListener("resize",schedule);
   delete root.dataset.size;
   root.style.removeProperty("--row");
  };
 },[active]);
 return layout;
}
