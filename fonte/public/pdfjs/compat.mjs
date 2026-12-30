if(!Uint8Array.prototype.toHex) Object.defineProperty(Uint8Array.prototype,'toHex',{configurable:true,writable:true,value(){
 return Array.from(this,b=>b.toString(16).padStart(2,'0')).join('');
}});
if(!Uint8Array.prototype.toBase64) Object.defineProperty(Uint8Array.prototype,'toBase64',{configurable:true,writable:true,value(){
 let s='';for(let i=0;i<this.length;i+=8192)s+=String.fromCharCode(...this.subarray(i,i+8192));return btoa(s);
}});
if(!Uint8Array.fromBase64) Uint8Array.fromBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
