'use strict';
globalThis.Vision23=(()=>{
 let model;
 const load=()=>model??=fetch('/vision23.json').then(r=>{if(!r.ok)throw Error('Modelo indisponível');return r.json()}).catch(e=>{model=null;throw e});
 function analyze(d,w,h){
  const bins=Array.from({length:4},()=>new Uint32Array(256)),edge=new Uint32Array(4);
  let n=0,m=0;
  for(let y=0;y<h;y+=Math.max(1,h>>9))for(let x=0;x<w;x+=Math.max(1,w>>9)){
    const i=(y*w+x)*4;if(d[i+3]<240)continue;
    const r=d[i],g=d[i+1],b=d[i+2],l=(77*r+150*g+29*b)>>8;
    const border=x<2||y<2||x>=w-2||y>=h-2;
    bins[0][r]++;bins[1][g]++;bins[2][b]++;bins[3][l]++;
    if(border){edge[0]+=r;edge[1]+=g;edge[2]+=b;edge[3]+=l}
    n++;if(border)m++
  }
  if(!n||!m)return;
  const stats=bins.map(hist=>{
   let l=0,r=255;for(let v=0;l<255&&v+hist[l]<n*.005;l++)v+=hist[l];
   for(let v=0;r>0&&v+hist[r]<n*.005;r--)v+=hist[r];
   return {l,r,span:r-l}
  });
  let channel=3;
  if(stats[3].span<90)for(let k=0;k<3;k++)if(stats[k].span>stats[channel].span*1.35)channel=k;
  const {l,r,span}=stats[channel],mid=(l+r)/2,light=edge[channel]/m>mid;
  if(span<8)return;
  const value=i=>channel===3?(77*d[i]+150*d[i+1]+29*d[i+2])>>8:d[i+channel];
  return {channel,span,light,l,r,value,ink:i=>d[i+3]>200&&(light?value(i)<mid:value(i)>mid)}
 }
 function scaleHint(img,a,tree){
  const {width:w,height:h}=img;if(!a||w*h<110000||!a.light&&a.span<28)return false;
  const xRuns=[],yRuns=[],rows=[],occupied=new Uint8Array(h);
  function sample(len,n,sx,sy,arr,horizontal){
   for(let j=0;j<n;j+=Math.max(1,Math.ceil(n/250))){
    let run=0;
    for(let i=0;i<=len;i++){
     if(i<len&&a.ink(4*(j*sy+i*sx))){run++;if(!horizontal)occupied[i]=1}
     else if(run){arr.push(run);run=0}
    }
   }
  }
  sample(w,h,1,w,xRuns,true);sample(h,w,w,1,yRuns,false);
  let k=0;for(let y=0;y<=h;y++)if(occupied[y])k++;else if(k){rows.push(k);k=0}
  if(!rows.length||Math.min(...rows)<38||Math.max(...rows)>165||xRuns.length<40||yRuns.length<40)return false;
  const features=[xRuns,yRuns,rows].flatMap(arr=>{arr.sort((x,y)=>x-y);return [.25,.5,.8,.95].map(q=>arr[Math.floor(q*arr.length)])});
  while(Array.isArray(tree))tree=tree[features[tree[0]]<=tree[1]?2:3];
  return tree>=.9&&features[1]>=3&&features[5]>=3
 }
 function glyph(img,net){
  const {width:w,height:h,data:d}=img,a=analyze(d,w,h);
  if(!a)throw Error('Use fundo uniforme e uma letra com contraste.');
  let x0=w,x1=0,y0=h,y1=0;
  const val=(x,y)=>Math.min(1,Math.max(0,(a.light?a.r-a.value((y*w+x)*4):a.value((y*w+x)*4)-a.l)/a.span));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(val(x,y)>.25){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  let v=[],bw=x1-x0+1,bh=y1-y0+1;
  if(bw<1||bh<1)throw Error('Nenhum caractere encontrado.');
  for(let y=0;y<16;y++)for(let x=0;x<16;x++)v.push(val(x0+Math.floor((x+.5)*bw/16),y0+Math.floor((y+.5)*bh/16)));
  v.push(Math.min(2,bw/bh));
  net.weights.forEach((M,k)=>{
   const out=net.bias[k].slice();
   for(let i=0;i<v.length;i++)if(v[i])for(let j=0;j<out.length;j++)out[j]+=v[i]*M[i][j];
   v=k?out:out.map(x=>Math.max(x,0));
  });
  return v.map((score,i)=>[net.glyphs[i],score]).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0])
 }
 return {load,analyze,scaleHint,glyph}
})();

Vision23.tree=[8,36.5,[9,34.5,[8,33.5,[8,32.5,0.0,[3,15.5,0.0,0.01316]],[6,9.5,[3,13.5,0.05556,0.1039],0.0]],[4,1.5,0.52941,[8,35.5,[3,16.5,0.09756,0.18333],[3,17.5,0.25743,0.40323]]]],[10,46.5,[3,24.5,[6,8.5,[6,4.5,[10,41.5,0.85393,1.0],[1,4.5,0.63776,0.85214]],[7,34.5,[6,18.5,0.51712,0.25373],[6,20.5,0.83333,0.67073]]],[1,8.5,[9,39.5,0.81818,[6,9.5,0.95876,0.90083]],0.75758]],[8,61.5,[3,26.5,[3,8.5,0.71795,[6,7.5,0.98446,0.88589]],[0,7.5,[2,16.5,1.0,0.98529],[3,31.5,0.93007,1.0]]],[3,13.5,[7,34.5,[6,7.5,1.0,0.89103],[7,43.5,0.97619,1.0]],[10,68.5,[3,28.5,0.97041,1.0],[3,17.5,0.99452,0.99976]]]]]];
