/* Brazilian Portuguese, audio channel only. Source pages remain byte-identical. */
'use strict';
(function(root){
 const ones='zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove'.split(' ');
 const tens='- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split(' ');
 const hundreds='- cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split(' ');
 const months='janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ');
 function digits(n){return [...String(n)].map(c=>ones[Number(c)]||c).join(' ')}
 function number(n,f=false){
   if(typeof n==='string'&&(/^0\d/.test(n)||n.length>12))return digits(n);
   n=Number(n);
   if(!Number.isSafeInteger(n))return String(n);
   if(n<0)return 'menos '+number(-n,f);
   if(n<20)return f&&(n===1||n===2)?['','uma','duas'][n]:ones[n];
   if(n===100)return 'cem';
   if(n<1000){
     const mod=n<100?10:100, r=n%mod, head=(n<100?tens:hundreds)[Math.floor(n/mod)];
     return (f?head.replace(/os$/,'as'):head)+(r?' e '+number(r,f):'');
   }
   for(const [base,a,b] of [[1e9,'um bilhão','bilhões'],[1e6,'um milhão','milhões'],[1000,'mil','mil']]){
     if(n<base)continue;
     const q=Math.floor(n/base),r=n%base;
     const front=q===1?a:number(q,base===1000&&f)+' '+b;
     return front+(!r?'':(r<100||r<1000&&r%100===0?' e ':' ')+number(r,f));
   }
 }
 function decimal(raw,f=false){
   const [whole,frac]=raw.replaceAll('.','').split(',');
   return number(whole,f)+(frac?' vírgula '+(frac.startsWith('0')||frac.length>2?digits(frac):number(frac)):'');
 }
 function real(raw){
   const [main,c='']=raw.replaceAll('.','').split(',');
   const x=Number(main),cent=Number(c.padEnd(2,'0'));
   return [(x||!cent)?number(x)+(x===1?' real':x&&x%1e6===0?' de reais':' reais'):'',cent?number(cent)+(cent===1?' centavo':' centavos'):''].filter(Boolean).join(' e ');
 }
 const ord='- primeiro segundo terceiro quarto quinto sexto sétimo oitavo nono décimo'.split(' ');
 function ordinal(n,f){
   if(n<1||n>99)return number(n);
   const a=n<11?ord[n]:['','décimo','vigésimo','trigésimo','quadragésimo','quinquagésimo','sexagésimo','septuagésimo','octogésimo','nonagésimo'][Math.floor(n/10)]+(n%10?' '+ord[n%10]:'');
   return f?a.replace(/o\b/g,'a'):a;
 }
 function time(h,m,s){
   h=+h;m=+m;s=+s||0;
   let a=h===0?'meia-noite':h===12?'meio-dia':number(h,true)+(h===1?' hora':' horas');
   if(m)a+=' e '+number(m)+(m===1?' minuto':' minutos');
   if(s)a+=' e '+number(s)+(s===1?' segundo':' segundos');
   return a;
 }
 const titles={sr:'senhor',sra:'senhora',srta:'senhorita',dr:'doutor',dra:'doutora',prof:'professor',profa:'professora',av:'avenida','pág':'página','págs':'páginas',cap:'capítulo',ex:'exemplo',etc:'etcétera',vol:'volume','núm':'número',tel:'telefone'};
 const abbr={HQ:'agá quê',HQs:'agá quês',HQS:'agá quês',EUA:'Estados Unidos',CPF:'cê pê éfe',RG:'érre gê',TV:'tevê',IA:'i a',PDF:'pê dê éfe',DC:'dê cê',MP:'eme pê',CBZ:'cê bê zê',DVD:'dê vê dê',USB:'u ésse bê',CD:'cê dê',GPS:'gê pê ésse',ONU:'ônu',SP:'São Paulo',RJ:'Rio de Janeiro'};
 const unit={'km/h':['quilômetro por hora','quilômetros por hora'],kg:['quilo','quilos'],g:['grama','gramas'],cm:['centímetro','centímetros'],mm:['milímetro','milímetros'],km:['quilômetro','quilômetros'],m:['metro','metros'],min:['minuto','minutos'],ml:['mililitro','mililitros'],l:['litro','litros'],'°c':['grau Celsius','graus Celsius']};
 function dictionary(raw){
   const entries=new Map();
   for(const l of String(raw||'').split(/\r?\n/).slice(0,100)){
     const i=l.indexOf('='), name=l.slice(0,i).trim().normalize('NFC').toLowerCase(),sound=l.slice(i+1).trim();
     if(i>0&&name&&name.length<=55&&sound.length<=90&&/[\p{L}]/u.test(sound)&&!/[<>]/.test(sound))entries.set(name,sound);
   }
   return entries;
 }
 function prepare(text,custom=''){
   let s=String(text||'').normalize('NFC').replace(/\u00ad/g,'').replace(/[\t\r\n\u00a0]+/g,' ').trim();
   const names=dictionary(custom);
   if(names.size){
     const keys=[...names.keys()].sort((a,b)=>b.length-a.length).map(k=>k.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&'));
     const rule=new RegExp('(?<![\\p{L}\\d])(?:'+keys.join('|')+')(?![\\p{L}\\d])','giu');
     s=s.replace(rule,t=>names.get(t.toLowerCase())??t);
   }
   if(!names.has('leo'))s=s.replace(/(?<!\p{L})Leo(?!\p{L})/gu,'Léo');
   s=s.replace(/(?<!\p{L})(srta|sra|sr|dra|dr|profa|prof|av|págs?|cap|ex|etc|vol|núm|tel)\.(?=\s|$|[,!?])/giu,(m,a,i,t)=>titles[a.toLowerCase()]+(a.toLowerCase()==='etc'&&/^(?:\s+[A-ZÀ-Ú]|$)/.test(t.slice(i+m.length))?'.':''))
     .replace(/(?<!\p{L})(dr|dra|sr|sra)(?=\s+\p{Lu})/giu,(m)=>titles[m.toLowerCase()])
     .replace(/(?<!\p{L})(HQs|HQS|GPS|EUA|PDF|CPF|USB|CBZ|DVD|HQ|RG|TV|IA|MP|DC|CD|SP|RJ|ONU)(?!\p{L})/gu,m=>abbr[m])
     .replace(/\b(?:n[.º°]|n\.º)\s*(?=\d)/giu,'número ')
     .replace(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/g,(t,d,m,y)=>{
       const date=new Date(Date.UTC(+y,+m-1,+d));
       if(+y<1000||date.getUTCMonth()!==+m-1||date.getUTCDate()!==+d)return t;
       return (+d===1?'primeiro':number(+d))+' de '+months[m-1]+' de '+number(+y);
     })
     .replace(/\b([01]?\d|2[0-3])(?:h|:)([0-5]\d)(?::([0-5]\d))?(?:min)?\b/giu,(_,h,m,ss)=>time(h,m,ss))
     .replace(/\b([01]?\d|2[0-3])h\b/gu,(_,h)=>time(h,0))
     .replace(/R\$\s*(\d+(?:\.\d{3})*(?:,\d{1,2})?)(?!\d|,\d)/giu,(_,a)=>real(a))
     .replace(/\b(\d{1,2})\.?([ºª])/gu,(_,n,g)=>ordinal(+n,g==='ª'))
     .replace(/(^|[\s(])[-−](?=\d)/gu,'$1menos ')
     .replace(/(\d+(?:\.\d{3})*(?:,\d+)?)\s*(km\/h|km|kg|cm|mm|min|ml|g|l|m|°c)(?!\p{L})/giu,(_,n,u)=>decimal(n)+' '+unit[u.toLowerCase()][Number(n.replaceAll('.','').replace(',','.'))===1?0:1])
     .replace(/\b(\d+(?:\.\d{3})*(?:,\d+)?)\s*%/gu,(_,n)=>decimal(n)+' por cento')
     .replace(/(?<![\p{L}\d])(\d+(?:\.\d{3})*(?:,\d+)?)(?![\p{L}\d])/gu,(m,a,i,t)=>decimal(a,/^\s+(?:horas?|meninas?|pessoas?|vez(?:es)?|páginas?|casas?|noites?|mulheres|crianças?|estrelas?|semanas?|moedas?|irmãs?|amigas?|garotas?|histórias?|palavras?|patas?|flores)(?!\p{L})/iu.test(t.slice(i+m.length))))
     .replace(/\.{3,}/g,'…').replace(/^\s*[—–]\s*/u,'').replace(/ +[—–] +/gu,', ').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/gu,' ').replace(/\s+([,;.!?])/g,'$1').trim();
   return s;
 }
 const api={prepare,number,dictionary};
 root.FalaBR=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
