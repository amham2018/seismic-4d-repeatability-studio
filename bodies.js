// Four-neighbour components in ordinal bin space. Opposite signs never join.
function connectedBodies(lines, values, threshold, minBins, polarity="both"){
  if(!Number.isFinite(threshold)||threshold<0||!Number.isInteger(minBins)||minBins<1)
    throw RangeError("Use a nonnegative threshold and a positive integer bin count.");
  const rows=lines.length,cols=lines[0].length,seen=new Uint8Array(values.length),bodies=[];
  const valid=v=>Number.isFinite(v)&&Math.abs(v)>=threshold&&v!==0&&
    (polarity==="both"||(polarity==="positive"?v>0:v<0));
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const first=lines[row][col];
    if(seen[first]||!valid(values[first]))continue;
    const sign=Math.sign(values[first]),queue=[[row,col]],ids=[];
    seen[first]=1;
    let peak=first,sum=0;
    for(let q=0;q<queue.length;q++){
      const [r,c]=queue[q],j=lines[r][c];
      ids.push(j);sum+=values[j];
      if(Math.abs(values[j])>Math.abs(values[peak]))peak=j;
      for(const [y,x] of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]]){
        const i=lines[y]?.[x];
        if(i===undefined||seen[i]||!valid(values[i])||Math.sign(values[i])!==sign)continue;
        seen[i]=1;queue.push([y,x]);
      }
    }
    if(ids.length>=minBins)bodies.push({ids,peak,mean:sum/ids.length,sign});
  }
  return bodies.sort((a,b)=>b.ids.length-a.ids.length||Math.abs(values[b.peak])-Math.abs(values[a.peak]));
}
if(typeof module!=="undefined")module.exports={connectedBodies};
