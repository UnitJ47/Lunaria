'use strict';
// Decoder/encoder for fully local browser processing. Nothing is uploaded.
(() => {
const aliases = {utf8:'utf-8','utf-8-bom':'utf-8',sjis:'shift_jis',cp1252:'windows-1252',latin1:'iso-8859-1'};
const canonical = value => aliases[String(value).toLowerCase()] || String(value).toLowerCase();
function decodeTry(bytes, name) { try { return new TextDecoder(name,{fatal:true}).decode(bytes); } catch { return null; } }
function detectEncoding(bytes) {
  if(bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf) return {encoding:'utf-8',bom:'utf8',certainty:'BOM'};
  if(bytes[0]===0xff&&bytes[1]===0xfe) return {encoding:'utf-16le',bom:'utf16-le',certainty:'BOM'};
  if(bytes[0]===0xfe&&bytes[1]===0xff) return {encoding:'utf-16be',bom:'utf16-be',certainty:'BOM'};
  if(decodeTry(bytes,'utf-8')!==null) return {encoding:'utf-8',bom:null,certainty:'Alta'};
  const jp=decodeTry(bytes,'shift_jis');
  if(jp){const kana=(jp.match(/[\u3040-\u30ff]/gu)||[]).length;if(kana>=2&&kana/Math.max(1,jp.length)>=.015)return {encoding:'shift_jis',bom:null,certainty:'Estimativa'};}
  const gbk=decodeTry(bytes,'gbk');
  if(gbk){const han=(gbk.match(/[\u4e00-\u9fff]/gu)||[]).length;if(han>Math.max(3,gbk.length*.12))return {encoding:'gbk',bom:null,certainty:'Estimativa'};}
  return {encoding:'windows-1252',bom:null,certainty:'Estimativa'};
}
function decode(bytes,requested='auto'){
  const guess=detectEncoding(bytes);
  const encoding=requested==='auto'?guess.encoding:canonical(requested);
  let text;
  try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes);}catch{throw new Error(`A codificação ${encoding} não conseguiu ler este TXT. Tente escolher outra nas configurações avançadas.`);}
  return {text,encoding,bom:guess.bom,certainty:requested==='auto'?guess.certainty:'Escolhida'};
}
const special={0x20ac:0x80,0x201a:0x82,0x0192:0x83,0x201e:0x84,0x2026:0x85,0x2020:0x86,0x2021:0x87,0x02c6:0x88,0x2030:0x89,0x0160:0x8a,0x2039:0x8b,0x0152:0x8c,0x017d:0x8e,0x2018:0x91,0x2019:0x92,0x201c:0x93,0x201d:0x94,0x2022:0x95,0x2013:0x96,0x2014:0x97,0x02dc:0x98,0x2122:0x99,0x0161:0x9a,0x203a:0x9b,0x0153:0x9c,0x017e:0x9e,0x0178:0x9f};
function encode1252(text){const out=[];for(const c of text){const n=c.codePointAt(0);const x=n<0x80||(n>=0xa0&&n<=0xff)?n:special[n];if(x===undefined)throw new Error('A codificação Windows-1252 não suporta alguns caracteres da tradução. Selecione UTF-8 na saída.');out.push(x);}return new Uint8Array(out);}
function encode(text,inputEncoding,bom,outputEncoding='original'){
  const enc=canonical(outputEncoding==='original'?inputEncoding:outputEncoding);
  const raw=text.replace(/^\uFEFF/u,'');
  let bytes;
  if(enc==='utf-8')bytes=new TextEncoder().encode(raw);
  else if(enc==='utf-16le'||enc==='utf-16be'){
    bytes=new Uint8Array(raw.length*2);
    for(let i=0;i<raw.length;i++){const code=raw.charCodeAt(i),at=i*2;if(enc==='utf-16le'){bytes[at]=code&255;bytes[at+1]=code>>8;}else{bytes[at]=code>>8;bytes[at+1]=code&255;}}
  } else if(enc==='windows-1252')bytes=encode1252(raw);
  else throw new Error(`A saída na codificação ${enc} não é suportada com segurança. Selecione UTF-8. O arquivo original não será alterado.`);
  let prefix=[];
  if(outputEncoding==='utf-8-bom'||(outputEncoding==='original'&&bom==='utf8'))prefix=[239,187,191];
  else if(outputEncoding==='original'&&bom==='utf16-le')prefix=[255,254];
  else if(outputEncoding==='original'&&bom==='utf16-be')prefix=[254,255];
  if(!prefix.length)return bytes;
  const out=new Uint8Array(prefix.length+bytes.length);out.set(prefix);out.set(bytes,prefix.length);return out;
}
window.GuardatextoEncoding={detectEncoding,decode,encode,canonical};
})();
