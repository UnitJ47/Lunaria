const assert=require('node:assert/strict'), fs=require('fs'),G=require('../public/game-support'),C=require('../public/engine');
const html=`<!DOCTYPE html><html><head><script>let s="Hello";</script></head><body><tw-storydata name="Demo"><tw-passagedata pid="1" name="Start">Hello world! [[Continue|Next]] [[Next]] &lt;&lt;set $x to 1&gt;&gt;
&lt;&lt;if $x&gt;&gt;A warm day.&lt;&lt;/if&gt;&gt;</tw-passagedata><tw-passagedata name="StoryInit">&lt;&lt;set $x to 2&gt;&gt;</tw-passagedata></tw-storydata></body></html>`;
const rpy=`label start:
    e "Hello, [name]! {w=1.0}"
    menu:
        "Continue":
            jump next
    python:
        x = "Internal text"
    voice "audio/example.ogg"
    old "Original string"
    new "New string"
`;
for(const [f,x] of [[G.html,html],[G.rpy,rpy]]){
 const p=f(x,C,'en',[]),same=new Map(p.candidates.map(t=>[t,t]));
 console.log(p.candidates);
 assert.equal(G.assemble(p,same),x);
 const m=new Map(p.candidates.map(t=>[t,'Olá']));
 const y=G.assemble(p,m);assert.ok(y.includes('Olá'));
 if(f===G.html){assert.ok(y.includes('|Next]]'));assert.ok(y.includes('[[Next]]'));assert.ok(y.includes('&lt;&lt;set $x to 1&gt;&gt;'));}
 else {assert.ok(y.includes('[name]'));assert.ok(y.includes('{w=1.0}'));assert.ok(y.includes('x = "Internal text"'));assert.ok(y.includes('old "Original string"'));}
}
if(process.argv[2]){
 const data=fs.readFileSync(process.argv[2]),p=G.rvdata(data,C,'en',[]);
 console.log('Ruby candidates',p.candidates);
 assert.ok(p.candidates.includes('Hello world!'));assert.ok(!p.candidates.includes('internal_asset'));assert.ok(!p.candidates.includes('shared data'));
 assert.deepEqual(Buffer.from(G.assembleRuby(p,new Map(p.candidates.map(t=>[t,t])))),data);
 fs.writeFileSync(process.argv[2]+'.out',G.assembleRuby(p,new Map(p.candidates.map(t=>[t,'Olá mundo!']))));
}
console.log('game format tests passed');

const header=Buffer.alloc(64);header.write('DX');header.writeUInt16LE(8,2);assert.match(G.inspect(header,381326073,'wolf'),/DXArchive v8/);assert.match(G.inspect(header,64,'dat'),/não validado/);
