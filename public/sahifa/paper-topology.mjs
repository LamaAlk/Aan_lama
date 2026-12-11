// Shared, pure indexed paper topology. One independent closed shell per leaf.
export function leafTopology(rows, cols, count) {
  if (![rows, cols, count].every(Number.isInteger) || rows < 2 || cols < 2 || count < 1) throw new Error('invalid paper grid');
  const n=rows*cols;
  const chains=[Array.from({length:cols},(_,i)=>i),Array.from({length:cols},(_,i)=>(rows-1)*cols+i),Array.from({length:rows},(_,j)=>j*cols),Array.from({length:rows},(_,j)=>j*cols+cols-1)];
  const rimSource=[];const face=[],edge=[];
  for(const chain of chains){rimSource.push(...chain,...chain.map(i=>i+n));}
  const stride=2*n+rimSource.length;
  for(let s=0;s<count;s++){
    const o=s*stride;
    for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
      const a=o+j*cols+i,b=a+1,c=a+cols+1,d=a+cols;
      face.push(a,b,c,a,c,d,a+n,c+n,b+n,a+n,d+n,c+n);
    }
    let r=o+2*n;
    chains.forEach((chain,c)=>{
      const m=chain.length,flip=c===0||c===3;
      for(let q=0;q<m-1;q++){
        const a=r+q,b=a+1,a2=a+m,b2=b+m;
        if(flip)edge.push(b,a,a2,b,a2,b2);else edge.push(a,b,b2,a,b2,a2);
      }
      r+=2*m;
    });
  }
  return {stride,n,chains,rimSource,faceCount:face.length,edgeCount:edge.length,index:new Uint32Array([...face,...edge])};
}
