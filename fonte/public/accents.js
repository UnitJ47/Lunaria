'use strict';
(function(root,factory){
  const lib=factory();
  if(typeof module==='object'&&module.exports)module.exports=lib;
  if(root)root.GuardatextoAccents=lib;
})(typeof window!=='undefined'?window:null,function(){
  const groups=[
    ['a','áàâãäåāăąǎȁȃạảấầẩẫậắằẳẵặ'],
    ['e','éèêëēĕėęěȅȇẹẻẽếềểễệ'],
    ['i','íìîïĩīĭįıǐȉȋịỉ'],
    ['o','óòôõöōŏőǒȍȏọỏốồổỗộớờởỡợ'],
    ['u','úùûüũūŭůűųǔȕȗụủứừửữự'],
    ['c','çćĉċč'],['n','ñńņň'],['y','ýÿŷȳỳỵỷỹ']
  ];
  const map=new Map();
  for(const [base,letters] of groups)for(const ch of letters){
    map.set(ch,base);map.set(ch.toUpperCase(),base.toUpperCase());
  }
  function withoutAccents(text){
    if(typeof text!=='string')throw new TypeError('A saída precisa ser um texto.');
    // Explicit mapping, then remove combining marks only from Latin letters.
    // Preserve punctuation, line breaks, emoji, and other writing systems.
    return Array.from(text,ch=>map.get(ch)??ch).join('')
      .replace(/\p{Script=Latin}\p{M}*/gu,cluster=>
        cluster.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC'));
  }
  function convert(text,mode='keep'){
    if(mode==='keep')return text;
    if(mode==='remove'||mode==='only')return withoutAccents(text);
    throw Error('Modo de acentuação inválido.');
  }
  function containsAccent(text){return withoutAccents(text)!==text;}
  function identityMap(texts){return new Map(texts.map(t=>[t,t]));}
  return {withoutAccents,convert,containsAccent,identityMap};
});
