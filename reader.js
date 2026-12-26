function synth(sections,opt){
 const {dz,hz,dx}=opt, dt=sections[0].d,n=sections[0].data[0].length;
 check(dz>0 && dz<=10000 && hz>0 && hz*dt<=250 && dx>=0 && dx<=10000,"Use positive depth spacing and frequency, at least four samples per cycle and valid trace spacing.");
 let duration=Infinity;
 for(const {data} of sections)for(let i=0;i<n;i++){
   let t=0;
   for(const row of data){
     check(row[i]>=100 && row[i]<=20000,"Vp must be 100–20,000 m/s.");
     t+=2000*dz/row[i];
   }
   duration=Math.min(duration,t);
 }
 const m=Math.floor(duration/dt)+1;
 size(n,m);
 const radius=Math.ceil(1500/(hz*dt));
 check(radius*n*sections[0].data.length<80000000,"Reduce grid size or increase sample interval or frequency.");
 for(const s of sections){
   const v=s.data,out=Array.from({length:m},()=>new Float64Array(n));
   for(let i=0;i<n;i++){
     let t=0;
     for(let j=1;j<v.length;j++){
       const a=v[j-1][i],b=v[j][i];
       t+=2000*dz/a/dt;
       if(t>m+radius)break;
       if(a===b)continue;
       const r=(b-a)/(a+b);
       for(let k=Math.max(0,Math.ceil(t-radius));k<=Math.min(m-1,t+radius);k++){
         const q=(Math.PI*hz*dt*(k-t)/1000)**2;
         out[k][i]+=r*(1-2*q)*Math.exp(-q);
       }
     }
   }
   const z=new Int32Array(n),end=Float64Array.from(v[0],a=>2000*dz/a);
   if(dx>0)for(let k=0;k<m;k++){
     const row=out[k],src=row.slice();
     for(let i=0;i<n;i++){
       while(end[i]<k*dt && z[i]<v.length-1)end[i]+=2000*dz/v[++z[i]][i];
       const sigma=v[z[i]][i]/(4*hz*dx);
       check(sigma<=16,"Lateral kernel too wide. Increase spacing or frequency.");
       let w=0,sum=0;
       for(let l=Math.max(0,i-Math.ceil(3*sigma));l<=Math.min(n-1,i+Math.ceil(3*sigma));l++){
         const g=Math.exp(-0.5*((l-i)/sigma)**2);
         w+=g;sum+=g*src[l];
       }
       row[i]=sum/w;
     }
   }
   s.data=out;
   s.format='Vp '+dz+' m · '+hz+' Hz · '+(dx?'Gaussian dx '+dx+' m':'1D');
 }
}
// Each parsed section is sample-major, matching the display and QC loops.
function check(ok, message) {
  if (!ok) throw Error(message);
}
function size(n, m) {
  check(
    n >= 2 && m >= 2 && n <= 16000 && m <= 16000 && n * m <= 2000000,
    "Use 2–16,000 traces and samples, up to 2 million values per survey.",
  );
}
function csv(text, d, t) {
  check(
    d >= 0.00001 && d <= 10000 && Math.abs(t) < 1e8,
    "Check the first sample and interval (0.00001–10000 ms).",
  );
  const rows = text.trim().split(/\r?\n/),
    n = rows[0].split(",").length;
  size(n, rows.length);
  const data = rows.map((row, i) => {
    const fields = row.split(",");
    check(
      fields.length === n &&
        fields.every(
          (v) =>
            /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v.trim()) &&
            Math.abs(+v) <= 1e75,
        ),
      "Invalid CSV data on row " + (i + 1),
    );
    return Float64Array.from(fields, Number);
  });
  return { data, d, t, format: "CSV", keys: [] };
}
function layout(buf,total=buf.byteLength) {
  const v = new DataView(buf),
    u = (p) => v.getUint16(p),
    i = (p) => v.getInt16(p);
  check(v.byteLength >= 3600, "Incomplete SEG-Y file header.");
  const code = u(3224),
    bytes = { 1: 4, 2: 4, 3: 2, 5: 4, 8: 1 }[code],
    rev = u(3500),
    ext = rev ? i(3504) : 0;
  check(
    bytes && (rev === 0 || rev === 256) && ext >= 0,
    "Expected big-endian SEG-Y rev 0/1, format 1, 2, 3, 5 or 8 with known header count.",
  );
  const first = 3600 + ext * 3200,
    m = u(3220),
    intervalUs = u(3216),
    d = intervalUs / 1000,
    stride = 240 + bytes * m,
    n = (total - first) / stride;
  check(
    d && n>=2 && m>=2 && Number.isInteger(n),
    "Check interval, fixed trace length and file completeness.",
  );
  return {first,m,intervalUs,d,stride,n,code,bytes,rev};
}
function segy(buf,header=layout(buf),range={}) {
  const {first,m:full,intervalUs,d,stride,n,code,bytes,rev}=header;
  const from=range.sample??0,m=range.count??full;
  check(Number.isInteger(from)&&from>=0&&Number.isInteger(m)&&from+m<=full,"Invalid SEG-Y sample range.");
  size(n,m);
  const v=new DataView(buf),u=p=>v.getUint16(p),i=p=>v.getInt16(p);
  const origin=i(first+108),t=origin+from*d,
    data=Array.from({length:m},()=>new Float64Array(n)),keys=[],headers=[],dead=[],coordinates=[];
  function value(p) {
    if (code === 5) return v.getFloat32(p);
    if (code === 2) return v.getInt32(p);
    if (code === 3) return i(p);
    if (code === 8) return v.getInt8(p);
    const x = v.getUint32(p);
    return (
      (((x >>> 31 ? -1 : 1) * (x & 0xffffff)) / 16777216) *
      16 ** (((x >>> 24) & 127) - 64)
    );
  }
  for (let a = 0; a < n; a++) {
    const p = first + a * stride;
    check(
      (u(p + 114) || full) === full &&
        (u(p + 116) || intervalUs) === intervalUs &&
        i(p + 108) === origin,
      "Inconsistent sampling or delay at trace " + (a + 1),
    );
    const il = v.getInt32(p + 188),
      xl = v.getInt32(p + 192);
    keys.push(rev ? il + "/" + xl : "");
    headers.push(new Uint8Array(buf.slice(p,p+240)));
    if(!rev)headers[a].fill(0,180,188); // Rev 0 does not define CDP X/Y here.
    dead.push([2,3].includes(i(p+28)));
    const scalar=i(p+70),scale=scalar<0?-1/scalar:scalar||1;
    const x=v.getInt32(p+180),y=v.getInt32(p+184);
    coordinates.push(rev&&(x||y)?[x*scale,y*scale,i(p+88)]:null);
    check(!rev||[0,1,-1].includes(i(p+214)),"Unsupported SEG-Y time scalar. Normalize the trace headers first.");
    for (let j = 0; j < m; j++) {
      const x = value(p + 240 + (from+j) * bytes);
      check(Number.isFinite(x), "Nonfinite amplitude at trace " + (a + 1));
      data[j][a] = x;
    }
  }
  if(keys.every(x=>x==="0/0"))keys.fill("");
  return {
    data,d,t,keys,headers,dead,coordinates,
    format: "SEG-Y " + (rev ? 1 : 0) + " · format " + code,
  };
}
async function readBlock(file,range={}){
  const main=await file.slice(0,3600).arrayBuffer(),head=layout(main,file.size);
  const first=(range.first??1)-1,last=range.last??head.n;
  const sample=(range.start??1)-1,count=(range.end??head.m)-sample;
  check(Number.isInteger(first)&&Number.isInteger(last)&&first>=0&&last<=head.n&&last>first,
    "Trace range must be inside 1–"+head.n+".");
  check(Number.isInteger(sample)&&Number.isInteger(count)&&sample>=0&&sample+count<=head.m,
    "Sample range must be inside 1–"+head.m+".");
  const n=last-first;
  size(n,count);
  check(head.stride*n<=128000000,"Selected trace block exceeds 128 MB. Reduce the trace range.");
  const start=head.first+first*head.stride;
  const section=segy(await file.slice(start,start+n*head.stride).arrayBuffer(),{...head,first:0,n},{sample,count});
  section.selection={fileTraces:head.n,fileSamples:head.m,first:first+1,last,start:sample+1,end:sample+count};
  return section;
}
function pair(a,b,reorder=false) {
  check(
    a.data.length === b.data.length &&
      a.data[0].length === b.data[0].length &&
      a.d === b.d &&
      a.t === b.t,
    "Dimensions, interval and first sample must match.",
  );
  const n=a.data[0].length;
  check(a.keys.length===b.keys.length,"Geometry header count differs.");
  if(!a.keys.some(Boolean)&&!b.keys.some(Boolean))return "Paired by position · verify trace order";
  check(a.keys.every(Boolean)&&b.keys.every(Boolean),"Incomplete IL/XL header coverage.");
  check(new Set(a.keys).size===n&&new Set(b.keys).size===n,"Duplicate IL/XL bins. Supply one post-stack trace per bin.");
  let mode="IL/XL headers matched";
  if(a.keys.some((key,i)=>key!==b.keys[i])){
    check(reorder,"Inline/crossline headers differ. Enable bin matching only for identical IL/XL sets.");
    const lookup=new Map(b.keys.map((key,j)=>[key,j]));
    const order=a.keys.map(key=>lookup.get(key));
    check(order.every(Number.isInteger),"The selected blocks do not contain identical IL/XL bins.");
    b.data=b.data.map(row=>Float64Array.from(order,i=>row[i]));
    for(const field of ["keys","coordinates","dead","headers"])if(b[field])b[field]=order.map(i=>b[field][i]);
    b.order=order.map(i=>i+1);
    mode="Monitor reordered by IL/XL";
  }
  return mode;
}
function inspectPair(a,b,mode,files,allowEmpty=false){
  const excluded=[],reasons=[],coordinateIssues=[],count=a.data[0].length;
  let compared=0,mismatch=0,maxOffset=0,unitsMismatch=0;
  for(let i=0;i<count;i++){
    const x=a.coordinates?.[i],y=b.coordinates?.[i];
    if(x&&y){
      if(x[2]!==y[2]){unitsMismatch++;coordinateIssues.push({trace:i+1,baseline:x,monitor:y})}
      else{
        compared++;
        const distance=Math.hypot(x[0]-y[0],x[1]-y[1]);
        if(distance>1e-6){mismatch++;coordinateIssues.push({trace:i+1,baseline:x,monitor:y,distance})}
        maxOffset=Math.max(maxOffset,distance);
      }
    }
    const reason=[a,b].map((s,k)=>s.dead?.[i]?"dead/dummy":s.data.some(row=>row[i]!==0)?"":"zero energy")
      .map((reason,k)=>reason?(k?"Monitor ":"Baseline ")+reason:"").filter(Boolean).join(" + ");
    excluded.push(!!reason);reasons.push(reason);
  }
  check(allowEmpty||!excluded.every(Boolean),"No usable pairs. Every trace is dead, dummy or missing energy.");
  return {mode,files:files.map(f=>({name:f.name,bytes:f.size})),selection:[a.selection,b.selection],
    formats:[a.format,b.format],compared,mismatch,maxOffset,unitsMismatch,coordinateIssues,excluded,reasons,
    order:b.order||null,coordinates:a.coordinates,headers:a.headers};
}
if (typeof self !== "undefined")
  self.onmessage = async ({ data: { files, d, t,opt,range,reorder } }) => {
    try {
      const sections = [];
      for (const file of files) {
        if(/\.csv$/i.test(file.name))check(file.size <= 48000000, "Maximum file size is 48 MB.");
        try {
          sections.push(
            /\.csv$/i.test(file.name)
              ? csv(await file.text(), d, t)
              : await readBlock(file,range),
          );
        } catch (e) {
          throw Error(file.name + " — " + e.message);
        }
      }
      const [a, b] = sections,
        mode = pair(a,b,reorder);
      if(opt)synth(sections,opt);
      const audit=inspectPair(a,b,mode,files);
      delete a.headers;delete b.headers;
      self.postMessage(
        {a,b,audit,mode:opt?a.format:mode},
        sections.flatMap((x) => x.data.map((row) => row.buffer)),
      );
    } catch (e) {
      self.postMessage({ error: e.message });
    }
  };
if (typeof module !== "undefined") module.exports = { csv, segy, pair, synth,layout,readBlock,inspectPair };
