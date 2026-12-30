'use strict';
importScripts('translator-worker.js');
let initialization, activePivot;
worker.run=async function(lang, texts, assets, english){
  initialization ||= worker.initialize({cacheSize:8192,useNativeIntGemm:typeof WebAssembly.mozIntGemm==='function'});
  await initialization;
  async function load(code,files){
    const pair={from:code,to:code==='en'?'pt':'en'};
    if(worker.hasTranslationModel(pair))return pair;
    if(!files)throw Error('Modelo indisponível');
    if(code!=='en' && activePivot && activePivot!==code)worker.freeTranslationModel({from:activePivot,to:'en'});
    worker.loadTranslationModel(pair,{model:files.model,shortlist:files.lex,vocabs:files.vocab?[files.vocab]:[files.srcvocab,files.trgvocab]});
    if(code!=='en')activePivot=code;
    return pair;
  }
  // PT → EN and EN → PT are direct. Only other sources need two passes.
  const models=[];
  if(lang!=='en')models.push(await load(lang,assets));
  if(lang!=='pt')models.push(await load('en',english));
  if(!texts.length)return [];
  return worker.translate({models,texts:texts.map(text=>({text,html:false,qualityScores:false}))}).map(x=>x.target.text);
};
