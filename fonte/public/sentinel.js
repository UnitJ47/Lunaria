'use strict';
// Sentinel: conservative language/structure checks, not a semantic quality score.
const MosaicoSentinel=(()=>{
  const words=new Set('the you your yours with from welcome please hello what where when which would should could have has are were will this that these those their them open close save load choose select cancel inventory settings attack defend continue game morning night door traveler forest village bridge book'.split(' '));
  const obvious=new Set(['hello','goodbye','welcome','inventory','settings','save','load','cancel','continue','attack','defend','choose','select','open','close']);
  const foreign=/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Thai}]/gu;
  const clean=t=>String(t).normalize('NFC').trim().replace(/\s+/gu,' ').toLowerCase();
  const foreignCount=t=>(String(t).match(foreign)||[]).length;
  function issue(source,value,settings,core){
    if(typeof value!=='string'||!value.trim())return {kind:'missing',reason:'Trecho sem tradução'};
    if(/[\x00-\x08\x0b-\x1f\x7f\u2028\u2029\n]/u.test(value))return {kind:'invalid',reason:'Controle ou quebra de linha introduzido'};
    if(core?.protectedCodes&&JSON.stringify(core.protectedCodes(source))!==JSON.stringify(core.protectedCodes(value)))return {kind:'invalid',reason:'Marcadores técnicos divergentes'};
    if(settings.mode==='accents'||(settings.lang==='pt'&&settings.target!=='en'))return null;
    const numbers=s=>s.match(/\p{Nd}+/gu)||[];
    if(JSON.stringify(numbers(source))!==JSON.stringify(numbers(value)))return {kind:'suspect',reason:'Confira os números e a ordem em que aparecem'};
    if(value.includes('�')&&!source.includes('�'))return {kind:'invalid',reason:'Caractere corrompido na tradução'};
    const a=clean(source),b=clean(value),lang=settings.lang||'auto';
    if(a===b){
      const ws=a.match(/\p{L}+/gu)||[];
      if((settings.target==='en'&&ws.filter(w=>/^(?:você|vocês|para|como|essa|esse|está|aqui|precisa|uma|vão|não|com|isso|que|tem|meu|minha|vamos|dos|das|ainda|mais|muito)$/.test(w)).length>=2)||foreignCount(a)>=2||((lang==='en'||lang==='auto')&&(ws.filter(w=>words.has(w)).length>=2||obvious.has(a.replace(/[.!?]+$/u,'')))))
        return {kind:'suspect',reason:'Texto provavelmente permaneceu no idioma original'};
    }
    if(foreignCount(source)>=3&&foreignCount(value)>=3)return {kind:'suspect',reason:'Caracteres do idioma de origem ainda presentes; conferir nomes e termos'};
    return null;
  }
  function inspect(texts,map,settings,core){
    const items=[],counts={total:texts.length,passed:0,missing:0,invalid:0,suspect:0};
    for(const text of texts){const item=issue(text,map.get(text),settings,core);if(item){counts[item.kind]++;items.push({text,language:settings.lang||'auto',kind:item.kind,reasons:[item.reason]});}else counts.passed++;}
    return {...counts,items};
  }
  async function review(texts,map,settings,core,retry,stop=()=>false,limit=256){
    const first=inspect(texts,map,settings,core),queue=first.items.filter(x=>x.kind!=='missing').slice(0,limit).map(x=>x.text);
    let repaired=0,attempted=0;
    if(queue.length&&!stop()){
      let candidate=new Map(),interrupted;
      try{attempted=queue.length;candidate=await retry(queue);}catch(e){candidate=e.partial||new Map();interrupted=e.interrupted?e:null;}
      for(const t of queue){const v=candidate.get(t);if(!issue(t,v,settings,core)){map.set(t,v);repaired++;}}
      if(interrupted){interrupted.partial=map;throw interrupted;}
    }
    const last=repaired?inspect(texts,map,settings,core):first;
    // Unsafe values never reach the exporter. Suspect translations remain
    // available for manual review; don't claim linguistic correctness.
    for(const item of last.items)if(item.kind==='invalid')map.delete(item.text);
    return {...last,attempted,repaired,checkedAt:new Date().toISOString(),structural:'Pendente'};
  }
  function report(a){
    return ['LUNÁRIA SENTINEL · Auditoria de tradução','Unidades únicas analisadas: '+a.total,'Sem alertas automáticos: '+a.passed,'Pendentes: '+a.missing,'Inválidas: '+a.invalid,'Suspeitas (conferência humana): '+a.suspect,'Reprocessadas nesta auditoria: '+(a.attempted||0),'Recuperadas: '+(a.repaired||0),'Estrutura: '+(a.structural||'Pendente'),'A ausência de alertas não comprova precisão semântica.'].join('\n');
  }
  return {inspect,issue,review,report};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MosaicoSentinel;
