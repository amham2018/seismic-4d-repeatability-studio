// Average paired amplitude-squared spectra before zero-phase synthesis.
// spectrum() supplies Hann coherent-gain corrected, one-sided amplitudes.
function ensemblePower(pairs,fft){
  let count=0,power;
  for(const pair of pairs){
    const F=pair.map(fft);
    if(!F.every(row=>row.some(v=>v>0)))continue;
    if(!power)power=F.map(row=>new Float64Array(row.length));
    F.forEach((row,q)=>row.forEach((v,i)=>power[q][i]+=v*v));
    count++;
  }
  if(!count)throw Error("No complete, energetic trace pairs in this selection.");
  return {count,amplitudes:power.map(row=>Array.from(row,x=>Math.sqrt(x/count)))};
}
function synthSignature(amp,r,phase){
  const end=amp.length-1,angle=phase*Math.PI/180;
  return Array.from({length:2*r+1},(_,j)=>{
    const lag=j-r;
    let v=0;
    for(let i=1;i<=end;i++)v+=amp[i]*Math.cos(Math.PI*lag*i/end+angle);
    return v;
  });
}
function applySignature(w,op){
  const out=Array(w.length+op.length-1).fill(0);
  w.forEach((a,i)=>op.forEach((b,j)=>out[i+j]+=a*b));
  return out;
}
if(typeof module!=="undefined")module.exports={ensemblePower,synthSignature,applySignature};

let signatureCache,signatureData;
function drawSignatures(){
  $("readTime").textContent="Statistical estimate · Assumed phase "+$("sigPhase").value+"°";
  const msg=$("sigInfo"),out=$("sigViews"),gate=$("sigGate");
  out.hidden=true;
  $("sigExport").disabled=true;
  if(!winResult){msg.textContent="Set valid analysis windows first.";return}
  if(signatureCache?.run!==winResult){
    const i=gate.selectedIndex;
    gate.replaceChildren(...winResult.config.windows.map((w,j)=>new Option(gateName(w,j),j)));
    gate.selectedIndex=clamp(i,0,gate.length-1);
  }
  const result=winResult.results[+gate.value],scope=$("sigScope").value;
  const token=scope==="one"?k:scope==="roi"?JSON.stringify(box):"all";
  try{
    if(scope==="roi"&&!box)throw Error("Drag a rectangle on the 4D analysis map to select an ROI.");
    if(result!==signatureCache?.result||token!==signatureCache.token){
      const ids=[];
      let size=Infinity;
      result.ranges.forEach((g,i)=>{
        if(!g||(scope==="one"&&i!==k)||(scope==="roi"&&!inBox(i)))return;
        size=Math.min(size,g[1]-g[0]+1);
        ids.push(i);
      });
      if(!ids.length||size<8)throw Error("Select a covered interval of at least eight samples.");
      function* pairs(){
        for(const i of ids){
          const first=result.ranges[i][0];
          const {x,y}=gateSamples(A,B,i,[first,first+size-1],s,null);
          yield [x,y];
        }
      }
      signatureCache={run:winResult,result,token,size,...ensemblePower(pairs(),spectrum)};
    }
    const {size,count,amplitudes}=signatureCache;
    const phase=+$("sigPhase").value,r=Math.min(Math.floor((size-1)/2),Math.max(1,Math.round(+$("sigSpan").value/(2*dt))));
    const waves=amplitudes.map(a=>synthSignature(a,r,phase));
    const scale=Math.max(...waves.flat().map(Math.abs));
    if(!scale)throw Error("No non-DC energy in this gate.");
    waves.forEach(w=>w.forEach((a,j)=>w[j]=a/scale));
    const op=result.operator?.coefficients;
    if(op)waves.push(applySignature(waves[1],op));
    const names=["Baseline","Monitor","Filtered monitor"];
    const pad=(waves.at(-1).length-1)/2;
    const series=waves.map(w=>Array.from({length:2*pad+1},(_,i)=>w[i-pad+(w.length-1)/2]??0));
    signatureData={series,pad,phase,names:names.slice(0,waves.length),count};
    out.hidden=false;
    $("sigExport").disabled=false;
    $("sigDegrees").textContent=phase+"°";
    msg.textContent=count.toLocaleString()+" trace pairs  ·  "+size+" samples per trace  ·  "+2*r*dt+" ms nominal span  ·  "+(op?"W"+(+winResult.config.train+1)+" FIR applied to monitor estimate":"Select 1D matching operator for a filtered comparison");
    const toggles=[...document.querySelectorAll("#sigLegend input")];
    toggles[2].parentElement.hidden=!op;
    if(!toggles.slice(0,waves.length).some(t=>t.checked))toggles[0].checked=true;
    $("sigOperator").hidden=!op;
    if(op)drawWavelet("sigImpulse",op);
    const specs=series.map(w=>operatorSpectrum(w,dt));
    $("sigStats").innerHTML="<tr><th>Wavelet</th><th>Peak Hz</th><th>−3 dB band (Hz)</th><th>Peak time (ms)</th></tr>"+specs.map((sp,i)=>{
      const peakIndex=sp.reduce((best,v,j)=>v[1]>sp[best][1]?j:best,0);
      const half=sp[peakIndex][1]/Math.sqrt(2);
      let low=peakIndex,high=peakIndex;
      while(low>0&&sp[low-1][1]>=half)low--;
      while(high<sp.length-1&&sp[high+1][1]>=half)high++;
      const w=series[i],j=w.reduce((best,v,t)=>Math.abs(v)>Math.abs(w[best])?t:best,0);
      return '<tr><td style="color:'+colors[i]+'">'+names[i]+'</td><td>'+shortNum(sp[peakIndex][0])+'</td><td>'+shortNum(sp[low][0])+' – '+shortNum(sp[high][0])+'</td><td>'+fmt((j-pad)*dt)+'</td></tr>';
    }).join("");
    const max=Math.max(...series.flat().map(Math.abs));
    const gain=Math.max(...specs.flat().map(x=>x[1]));
    const plots=[
      ["sigWave",series,-max,max,-pad*dt,dt,"ms"],
      ["sigAmp",specs.map(sp=>sp.map(x=>x[1])),0,gain,0,500/dt/512,"Hz"],
      ["sigAngle",specs.map(sp=>sp.map(x=>x[1]<gain*.01?null:x[2])),-180,180,0,500/dt/512,"Hz"]
    ];
    for(const [id,sets,min,top,start,step,units] of plots){
      const canvas=$(id),[ctx,W,H]=context(canvas),width=W-81,height=H-48;
      const N=sets[0].length-1,X=j=>51+width*j/N,Y=v=>14+(top-v)*height/(top-min);
      ctx.textAlign="right";
      for(let t=0;t<=4;t++){
        const y=min+(top-min)*t/4;
        line(ctx,[[51,Y(y)],[W-30,Y(y)]],y===0?"#607688":"#293f51");
        ctx.fillText(shortNum(y),46,Y(y)+4,42);
      }
      ctx.textAlign="center";
      const ticks=Math.min(N,W<520?4:8);
      for(let a=0;a<=ticks;a++){
        const j=Math.round(N*a/ticks);
        line(ctx,[[X(j),14],[X(j),H-34]],"#273b4b");
        ctx.fillText(shortNum(start+j*step),X(j),H-12,55);
      }
      sets.forEach((w,q)=>{
        if(!toggles[q].checked)return;
        ctx.strokeStyle=colors[q];ctx.lineWidth=1.9;ctx.beginPath();
        let last=null;
        const sub=id==="sigWave"?12:1;
        for(let j=0;j<=N*sub;j++){
          const t=j/sub,v=sub>1?waveletAt(w,t):w[j];
          if(v===null){last=null;continue}
          if(last===null||(id==="sigAngle"&&Math.abs(v-last)>180))ctx.moveTo(X(t),Y(v));
          else ctx.lineTo(X(t),Y(v));
          last=v;
        }
        ctx.stroke();
      });
      canvas.onpointermove=e=>{
        const j=clamp(Math.round((e.offsetX-51)*N/width),0,N);
        $("sigRead").textContent=shortNum(start+step*j)+" "+units+"   ·   "+sets.map((w,q)=>names[q]+" "+shortNum(w[j])).join("   ·   ");
      };
    }
  }catch(e){msg.textContent=e.message;out.hidden=true;$("sigExport").disabled=true}
}
function exportSignatures(){
  const {series,pad,names,phase,count}=signatureData;
  download("wavelets-W"+(1 + +$("sigGate").value)+".csv",["Time_ms,Assumed_phase_deg,Trace_pairs,"+names.join(","),...series[0].map((_,i)=>[(i-pad)*dt,phase,count,...series.map(w=>w[i])].join(","))].join("\n"),"text/csv");
}

function waveletSettings(){
  return {window:$("sigGate").selectedIndex,sigScope:$("sigScope").value,sigSpan:$("sigSpan").value,sigPhase:$("sigPhase").value,method:"Hann RMS spectrum, common peak, assumed phase"};
}
