// Trace-domain products share exactly the lag convention used by the 4D maps.
function productSupport(m,shift,coefficients){
  const r=coefficients?(coefficients.length-1)/2:0;
  return [Math.max(0,shift+r),Math.min(m-1,m-1+shift-r)];
}
function monitorValue(b,t,i,shift,coefficients){
  if(!coefficients)return b[t-shift]?.[i];
  const center=t-shift+(coefficients.length-1)/2;
  let value=0;
  for(let p=0;p<coefficients.length;p++)value+=coefficients[p]*b[center-p]?.[i];
  return value;
}
function seismicProduct({a,b,shift,coefficients,kind,excluded=[]}){
  const [start,end]=productSupport(a.length,shift,coefficients);
  if(end<=start)throw Error("Insufficient common support for seismic export.");
  const value=(j,i)=>excluded[i]?0:monitorValue(b,start+j,i,shift,coefficients)-
    (kind==="difference"?a[start+j][i]:0);
  return {start,end,count:end-start+1,value};
}
function writeSegy(options){
  const {a,dt,t0,keys,headers,excluded=[],kind,shift,coefficients}=options;
  const {start,count,value}=seismicProduct(options);
  const n=a[0].length,interval=dt*1000,origin=t0+start*dt;
  if(Math.abs(interval-Math.round(interval))>1e-6||interval<1||interval>65535||
     Math.abs(origin-Math.round(origin))>1e-6||origin< -32768||origin>32767)
    throw Error("SEG-Y requires an integer µs interval and integer ms delay in header range. Use matrix CSV.");
  const stride=240+4*count,buf=new ArrayBuffer(3600+stride*n),v=new DataView(buf);
  const lines=["STRATA 4D / POST-STACK / "+(kind==="difference"?"MONITOR MINUS BASELINE":"MONITOR"),
    "BASELINE TRACE ORDER / IEEE FLOAT32 / BIG ENDIAN / TIME IN MS",
    "MONITOR SHIFT "+shift+" SAMPLES / "+(coefficients?coefficients.length+" TAP CENTERED FIR":"NO FIR"),
    "COMMON SUPPORT ONLY / EXCLUDED TRACES ZERO FILLED WITH TRACE ID 2",
    "IL XL BYTES 189 193 WHEN KNOWN / VERIFY CRS AND COORDINATES BEFORE USE"];
  for(let i=0;i<40;i++){
    const line=("C"+String(i+1).padStart(2,"0")+" "+(lines[i]||"")).slice(0,80).padEnd(80);
    for(let j=0;j<80;j++)v.setUint8(i*80+j,line.charCodeAt(j));
  }
  for(const [offset,num] of [[3216,Math.round(interval)],[3220,count],[3224,5],[3500,256],[3502,1]])v.setUint16(offset,num);
  for(let i=0;i<n;i++){
    const p=3600+i*stride;
    // Retain baseline CDP identifier, scalar, coordinates and units. Do not
    // copy acquisition statics, mutes or scale factors onto derived amplitudes.
    if(headers?.[i])for(const [offset,len] of [[20,4],[70,2],[88,2],[180,8]])
      new Uint8Array(buf,p+offset,len).set(headers[i].subarray(offset,offset+len));
    v.setInt32(p,i+1);v.setInt32(p+4,i+1);
    v.setInt16(p+28,excluded[i]?2:1);v.setInt16(p+108,Math.round(origin));
    v.setUint16(p+114,count);v.setUint16(p+116,Math.round(interval));
    if(keys[i]){
      const [il,xl]=keys[i].split("/").map(Number);
      v.setInt32(p+188,il);v.setInt32(p+192,xl);
    }
    for(let j=0;j<count;j++){
      const z=Math.fround(value(j,i));
      if(!Number.isFinite(z))throw Error("Amplitude outside IEEE Float32 range. Use matrix CSV.");
      v.setFloat32(p+240+4*j,z);
    }
  }
  return buf;
}
if(typeof module!=="undefined")module.exports={writeSegy,seismicProduct,productSupport,monitorValue};

// Store standard ZIP entries locally. Files in a run stay together, without a CDN.
function deliveryArchive(files){
  const encode=new TextEncoder(),parts=[],directory=[];
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let k=0;k<8;k++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
    return i;
  });
  let position=0,dirLength=0;
  const now=new Date();
  const date=(now.getFullYear()-1980)*512+(now.getMonth()+1)*32+now.getDate();
  const clock=now.getHours()*2048+now.getMinutes()*32+(now.getSeconds()>>1);
  for(const [path,content] of Object.entries(files)){
    const name=encode.encode(path),data=typeof content==="string"?encode.encode(content):new Uint8Array(content);
    let crc=0xffffffff;
    for(const byte of data)crc=(crc>>>8)^table[(crc^byte)&255];
    const local=new Uint8Array(30+name.length),v=new DataView(local.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,2048,true);
    v.setUint16(10,clock,true);v.setUint16(12,date,true);v.setUint32(14,~crc,true);
    v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);
    local.set(name,30);
    const entry=new Uint8Array(46+name.length),e=new DataView(entry.buffer);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);entry.set(local.subarray(4,30),6);
    e.setUint32(42,position,true);entry.set(name,46);
    directory.push(entry);dirLength+=entry.length;
    parts.push(local,data);position+=local.length+data.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,directory.length,true);end.setUint16(10,directory.length,true);
  end.setUint32(12,dirLength,true);end.setUint32(16,position,true);
  return new Blob([...parts,...directory,end.buffer],{type:"application/zip"});
}
