// Time-domain structural templates. Coordinates are fractions of the survey grid.
const geologyNames={
  classic:"Original structure",arch:"Anticline",basin:"Syncline",tilt:"Dipping beds",
  graben:"Graben",horst:"Horst",roll:"Rollover anticline",dome:"Domal uplift",
  valley:"Incised valley",wedge:"Prograding wedge",fold:"Fold train"
};
const geoFields=[
  ["relief","Structural relief (ms)",52,0,64],
  ["azimuth","Rotation (°)",0,-180,180],
  ["spacing","Mean bed spacing (ms)",24,14,38],
  ["taper","Sand thickness variation (%)",30,0,90],
  ["geoSeed","Geology seed",19,1,2147483646]
];
function geologyAt(p,x,y){
  const a=p.azimuth*Math.PI/180,phase=(p.geoSeed*2.39996323)%(2*Math.PI);
  const u=(x-.5)*Math.cos(a)+(y-.5)*Math.sin(a);
  const v=(y-.5)*Math.cos(a)-(x-.5)*Math.sin(a);
  const s=u+.045*Math.sin(6*v+phase)+.04*Math.cos(phase);
  const g=(d,r)=>Math.exp(-((d/r)**2));
  let f,facies,block=s>.24?.5:-.5,growth=0;
  switch(p.geology){
    case "arch": f=.5-g(s,.23);facies=g(s,.32);break;
    case "basin": f=g(s,.29)-.5;facies=g(s,.25);break;
    case "tilt": f=u;facies=.5+u;break;
    case "graben": block=Math.abs(s)<.21?.5:-.5;f=.4-Math.min(.8,Math.abs(s)*2);facies=block+.5;growth=.7;break;
    case "horst": block=Math.abs(s)<.19?-.5:.5;f=Math.min(.9,Math.abs(s)*2)-.5;facies=.5-block;break;
    case "roll": block=s>-.17?.5:-.5;f=.42-.92*g(s-.05,.19);facies=g(s-.14,.29);growth=.55;break;
    case "dome": f=.5-g(s,.24)*g(v,.31);facies=.5-f;break;
    case "valley": facies=g(u+.14*Math.sin(9*v+phase),.14);f=.95*facies-.45;growth=.85;break;
    case "wedge": f=.5*Math.tanh(6*s);facies=.5-f;growth=-.8;break;
    case "fold": f=.5*Math.cos(15*s+v*3);facies=.5+.5*Math.cos(13*s-v);break;
  }
  const shift=p.relief*Math.max(-.5,Math.min(.5,f))+block*p.fault;
  const scale=1-p.taper/100*(1-Math.max(0,Math.min(1,facies)));
  return {shift,scale,growth,phase,u,v};
}
// Shared baseline horizons. Growth strata change dip progressively with burial.
function bedding(geo,z,depth){
  const {shift,growth,phase,u,v}=geo;
  const drape=shift*(1+growth*depth);
  const texture=3*Math.sin(6*u+v*4+phase+z*.83)+2*Math.cos(2.3*z+phase);
  const amplitude=.035*Math.sin(3.8*z+phase)+.022*Math.cos(7*z+2*v-u+phase*.6);
  return {offset:drape+texture,amplitude};
}
if(typeof module!=="undefined")module.exports={geologyNames,geoFields,geologyAt,bedding};
