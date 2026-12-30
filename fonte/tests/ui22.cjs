const fs=require('fs'),assert=require('node:assert/strict');
const ids={},html=fs.readFileSync('index.html','utf8');let download;
class Node22{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.value='';this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={toggle(){},add(){},remove(){},contains(){return false}}}
 setAttribute(k,v){this[k]=v} addEventListener(){} closest(){return new Node22()} append(...a){this.children.push(...a)} prepend(...a){this.children.unshift(...a)} replaceChildren(...a){this.children=a}
 querySelector(){return null}querySelectorAll(){return []}click(){if(this.href)download=fetch(this.href).then(x=>x.arrayBuffer());else return this.onclick?.()}
}
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))ids[id]=new Node22();
global.document={createElement:t=>new Node22(t),getElementById:id=>ids[id],addEventListener(){}};
global.window={innerWidth:1200,addEventListener(){}};global.confirm=()=>true;
global.SaveCore=require('../public/save-core.js');require('../public/renpy.js');require('../public/save-ui.js');
(async()=>{
 ids['save-a'].onchange({target:{files:[new File([fs.readFileSync(process.argv[2])],'slot.save')]}});
 await new Promise(r=>setTimeout(r,150));
 console.log(ids['save-status'].textContent,ids['save-diffs'].textContent);
 assert.equal(ids['save-studio'].dataset.engine,'ren');
console.log(ids["save-rows"].children.map(x=>x.children.map(y=>y.title)))
 let row=ids['save-rows'].children.find(x=>x.children[2]?.title==='/store.gold');
 let form=row.children.at(-1).children[0],field=form.children.find(n=>n.tagName==='INPUT');
 field.value='35000';field.oninput();form.onsubmit({preventDefault(){}});
 ids.undo.click();ids.redo.click();
 await ids['save-export'].click();assert(download,ids['save-status'].textContent);
 const save=await RenSave.decode(new Uint8Array(await download));assert.equal(save.data['store.gold'],35000);console.log('UI simulated OK');process.exit(0)
})()
