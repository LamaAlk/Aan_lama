import { useEffect, useState } from 'react';
export function measureContentFont(family:string, height:number) {
  const ctx=document.createElement('canvas').getContext('2d');
  if(!ctx)return height;
  ctx.font='100px '+family;
  const m=ctx.measureText('أبجد هَوِيّ حُروف 0123456789');
  const actual=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
  return actual>0?height*100/actual:height;
}
export function useContentFont(family:string,height:number) {
  const [size,setSize]=useState(height);
  useEffect(()=>{
    let alive=true;
    const apply=()=>{if(alive)setSize(measureContentFont(family,height));};
    apply();
    if(document.fonts)void document.fonts.load('100px '+family).then(apply,apply);
    return()=>{alive=false};
  },[family,height]);
  return size;
}
export function fittedTextHeight(requested:number,container:number) {
  return Math.min(Math.max(1,requested),Math.max(1,container));
}
