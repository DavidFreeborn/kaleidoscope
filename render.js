import {cover, view} from './optics.js';

function shader(gl,type,code){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,code);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  return sh;
}
function gpu(gl) {
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec2 world;
  layout(location=1) in vec2 original;
  uniform vec2 clipScale, origin, pixelScale, offset;
  uniform mat2 rotation;
  out vec2 uv, local;
  void main(){
    gl_Position=vec4(world*clipScale,0.,1.);
    local=original;
    uv=origin+pixelScale*(rotation*(original-offset));
  }`));
  gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  in vec2 uv,local;
  uniform sampler2D photo;
  uniform float showEdges;
  uniform vec3 bounds;
  out vec4 colour;
  void main(){
    vec4 texel=texture(photo,uv);
    vec3 rgb=mix(vec3(.06),texel.rgb,texel.a);
    if(showEdges>0.){
      // Half-plane distances are measured in units of the prism base.
      float top=bounds.y;
      float shift=bounds.x;
      float d;
      if(bounds.z>0.){
        d=min(min(local.x,1.-local.x),min(local.y,top-local.y));
      }else{
        float left=(top*local.x-shift*local.y)/length(vec2(top,shift));
        float right=(top*(1.-local.x)-(1.-shift)*local.y)/length(vec2(top,1.-shift));
        d=min(local.y,min(left,right));
      }
      rgb=mix(rgb,vec3(0.),.62*(1.-smoothstep(1.,1.75,d*showEdges)));
      rgb=mix(rgb,vec3(1.),.94*(1.-smoothstep(.18,.84,d*showEdges)));
    }
    colour=vec4(rgb,1.);
  }`));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);
  const loc={};
  for(const n of ['clipScale','origin','rotation','pixelScale','offset','bounds','showEdges'])loc[n]=gl.getUniformLocation(p,n);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  for(const i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,16,i*8)}
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  let count=0;
  return {
    image(im){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    mesh(tiles,v){
      const list=[],inds=v.length===3?[0,1,2]:[0,1,2,0,2,3];
      for(const tile of tiles)for(const i of inds)list.push(...tile[i],...v[i]);
      count=list.length/4;gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list),gl.STATIC_DRAW);
    },
    draw({L,cx,cy,k,co,si,v},s,im,w,h,d){
      gl.viewport(0,0,w,h);
      gl.uniform2f(loc.clipScale,2*L/w,-2*L/h);
      gl.uniform2f(loc.origin,s.x,s.y);
      gl.uniform2f(loc.pixelScale,k/im.width,k/im.height);
      gl.uniform2f(loc.offset,cx,cy);
      gl.uniformMatrix2fv(loc.rotation,false,[co,si,-si,co]);
      gl.uniform3f(loc.bounds,v[2][0],v[2][1],v.length===4?1:0);
      gl.uniform1f(loc.showEdges,s.edges?L/d:0);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
  };
}
function software(c){
  // Canvas fallback for systems with WebGL disabled.
  let pattern,frames;
  return {
    image(im){
      const surface=document.createElement('canvas');
      surface.width=2*im.width;surface.height=2*im.height;
      const g=surface.getContext('2d');
      for(let x of [-1,1])for(let y of [-1,1]){
        g.setTransform(x,0,0,y,x<0?surface.width:0,y<0?surface.height:0);g.drawImage(im,0,0);
      }
      pattern=c.createPattern(surface,'repeat');
    },
    mesh(tiles,v){
      frames=tiles.map(([a,b,z])=>{
        const A=b[0]-a[0],B=b[1]-a[1];
        return [A,B,(z[0]-a[0]-A*v[2][0])/v[2][1],(z[1]-a[1]-B*v[2][0])/v[2][1],...a];
      });
    },
    draw({L,cx,cy,k,co,si,v,X,Y},s,im,w,h,d){
      const path=new Path2D();path.moveTo(0,0);
      v.slice(1).forEach(([x,y])=>path.lineTo(x*L,y*L));path.closePath();
      pattern.setTransform(new DOMMatrix().translate(cx*L,cy*L).rotate(-s.angle).scale(L/k).translate(-X,-Y));
      c.resetTransform();c.fillStyle='#101010';c.fillRect(0,0,w,h);
      c.lineJoin='round';c.fillStyle=pattern;
      for(const [a,b,u,q,x,y] of frames){
        c.setTransform(a,b,u,q,w/2+x*L,h/2+y*L);
        c.strokeStyle=pattern;c.lineWidth=2;c.stroke(path);c.fill(path);
      }
      if(s.edges)for(const [a,b,u,q,x,y] of frames){
        c.setTransform(a,b,u,q,w/2+x*L,h/2+y*L);
        c.strokeStyle='#0007';c.lineWidth=3*d;c.stroke(path);
        c.strokeStyle='#fffd';c.lineWidth=d;c.stroke(path);
      }
    }
  };
}
export function createRenderer(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
  const engine=gl?gpu(gl):software(canvas.getContext('2d'));
  let last='',current;
  return function render(s,im,w,h,d) {
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    if(im!==current){engine.image(im);current=im}
    const config=view(s,w,h,im), {L,v}=config;
    // Quantise the visible region upwards. Never limit the number of copies
    // to a fixed radius, including in panoramic full-screen windows.
    const cols=Math.ceil(w/L),rows=Math.ceil(h/L),key=s.prism+':'+cols+':'+rows;
    if(key!==last){engine.mesh(cover(s.prism,cols,rows),v);last=key}
    engine.draw(config,s,im,w,h,d);
    return config;
  };
}
