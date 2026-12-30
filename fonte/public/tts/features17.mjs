// Identical feature extractor at training time and in the local speech worker.
export function features(text){
 const s=text.normalize('NFC').replace(/\s+/gu,' ').trim().toLowerCase(), n=Math.max(1,s.length);
 const count=(t,r)=>t.match(r)?.length||0;
 const marks=/[.;!?,:…—]/g;
 const vowels=/[aeiouáéíóúâêôãõàü]+/gu;
 const chars=Array.from(s.matchAll(marks),m=>[m.index/n,m[0]]);
 const stress=count(s,/[ãõáóéíúêâô]/gu),vo=count(s,vowels);
 return Array.from({length:10},(_,i)=>{
   const pos=(i+.5)/10;
   const a=Math.floor(i*n/10),b=Math.ceil((i+1)*n/10),w=s.slice(a,b),r=Math.max(1,w.length);
   const before=chars.filter(x=>x[0]<pos).at(-1)||[-1,''];
   const after=chars.find(x=>x[0]>=pos)||[2,''];
   return [
    pos,pos*pos,i===0?1:0,i===9?1:0,Math.min(n,245)/150,vo/n,stress/n,count(s,/ /g)/n,
    Math.min(8,chars.length)/4,count(s,/[,.!?]/g)/n,
    count(w,vowels)/r,count(w,/[áíúéóãõâêô]/g)/r,count(w,/ /g)/r,count(w,/[mnrs]/g)/r,
    count(w,/[pbtcdkg]/g)/r,count(w,/[szfxvçj]/g)/r,
    Math.min(.25,pos-before[0]),Math.min(.25,after[0]-pos),
    Math.min(.12,pos-before[0]),Math.min(.12,after[0]-pos),
    /[.!?…]/.test(after[1])?1:0,/[.!?…]/.test(before[1])?1:0
   ];
 });
}
if(typeof process==='object' && process.argv[1]?.endsWith('features17.mjs')){
 const {readFileSync}=await import('node:fs');
 for(const line of readFileSync(0,'utf8').trim().split('\n'))console.log(JSON.stringify(features(JSON.parse(line))));
}
