'use strict';
// Process luminance and contrast for large opaque source images on capable systems.
// A small sample estimates range. The detailed OCR pass still uses the CPU histogram.
globalThis.MosaicoRaster30=(()=>{
 let resources,disabled=false;
 function create(){
   const c=new OffscreenCanvas(1,1);
   const gl=c.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true});
   if(!gl)throw Error('WebGL 2 indisponível');
   const program=gl.createProgram();
   function shader(type,code){
     const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Filtro sem suporte');
     gl.attachShader(program,s);gl.deleteShader(s);
   }
   shader(gl.VERTEX_SHADER,`#version 300 es
    out vec2 uv;
    void main(){
      vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      uv=vec2(p.x,1.-p.y);
      gl_Position=vec4(p*2.-1.,0.,1.);
    }`);
   shader(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    in vec2 uv;
    uniform sampler2D source;
    uniform vec3 channel;
    uniform vec3 params;
    out vec4 color;
    void main(){
      vec4 s=texture(source,uv);
      float v=clamp((dot(s.rgb,channel)-params.x)*params.y,0.,1.);
      color=vec4(vec3(mix(v,1.-v,params.z)),1.);
    }`);
   gl.linkProgram(program);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Erro no filtro');
   gl.useProgram(program);
   const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
   for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
   for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
   return {gl,c,program,tex,cap:gl.getParameter(gl.MAX_TEXTURE_SIZE)};
 }
 function drop(){
   if(resources){resources.gl.getExtension('WEBGL_lose_context')?.loseContext();resources=null}
 }
 async function apply(bitmap,width,height){
   if(disabled||width*height<850000||bitmap.width>width*1.7||bitmap.height>height*1.7)return;
   try{
     const k=470/Math.max(width,height);
     const preview=new OffscreenCanvas(Math.max(1,Math.round(width*k)),Math.max(1,Math.round(height*k)));
     const ctx=preview.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,preview.width,preview.height);
     const d=ctx.getImageData(0,0,preview.width,preview.height).data;
     for(let i=3;i<d.length;i+=4)if(d[i]<250)return;
     const hint=Vision23.analyze(d,preview.width,preview.height);
     if(!hint||hint.span<65||hint.channel!==3)return;
     const started=performance.now();
     resources??=create();
     const {gl,c,program,cap}=resources;
     if(gl.isContextLost())throw Error('Contexto gráfico indisponível');
     if(Math.max(width,height,bitmap.width,bitmap.height)>cap)return;
     c.width=width;c.height=height;
     gl.viewport(0,0,width,height);gl.useProgram(program);
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
     gl.uniform3f(gl.getUniformLocation(program,'channel'),.299,.587,.114);
     gl.uniform3f(gl.getUniformLocation(program,'params'),hint.l/255,Math.min(3.6,255/hint.span),hint.light?0:1);
     gl.drawArrays(gl.TRIANGLES,0,3);
     if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('Falha gráfica');
     const blob=await c.convertToBlob({type:'image/png'});
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
     if(!blob.size||gl.isContextLost())throw Error('Quadro incompleto');
     // Avoid repeatedly waiting on an unusually slow driver.
     if(performance.now()-started>850){disabled=true;drop()}
     return {gpu:true,blob,sx:bitmap.width/width,sy:bitmap.height/height,width:bitmap.width,height:bitmap.height,shrink:true}
   }catch{disabled=true;drop()}
 }
 return {apply,drop};
})();
