import {cover, project, view} from './optics.js?v=5';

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
  uniform vec3 planes[8];
  uniform int sides;
  out vec4 colour;
  void main(){
    vec4 texel=texture(photo,uv);
    vec3 rgb=mix(vec3(.06),texel.rgb,texel.a);
    if(showEdges>0.){
      // Only the physical mirrors get outlines. A ray through a corner
      // may separate two visible regions without crossing a mirror here.
      float d=2.;
      for(int i=0;i<sides;i++){
        d=min(d,planes[i].z-dot(planes[i].xy,local));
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
  for(const n of ['clipScale','origin','rotation','pixelScale','offset','planes','sides','showEdges'])loc[n]=gl.getUniformLocation(p,n);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  for(const i of [0,1]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,2,gl.FLOAT,false,16,i*8)}
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  let count=0,borderCount=0;
  return {
    image(im){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    mesh(tiles,v){
      const list=[],borders=[];
      for(const tile of tiles){
        const world=tile.world??tile,local=tile.local??v;
        for(let j=1;j+1<world.length;j++){
          for(const i of [0,j,j+1])list.push(...world[i],...local[i]);
        }
        // At a corner ray, several short polygon edges can meet a long
        // one. Subpixel rasterisation may round these edges differently.
        // Underpaint them with the same texture before filling the faces.
        if(tile.world)for(let i=0;i<world.length;i++){
          const j=(i+1)%world.length;
          borders.push(...world[i],...local[i],...world[j],...local[j]);
        }
      }
      gl.uniform1i(loc.sides,v.length);
      gl.uniform3fv(loc.planes,v.flatMap(([x,y],i)=>{
        const [X,Y]=v[(i+1)%v.length],len=Math.hypot(X-x,Y-y);
        const a=(Y-y)/len,b=(x-X)/len;
        return [a,b,a*x+b*y];
      }));
      count=list.length/4;borderCount=borders.length/4;
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list.concat(borders)),gl.STATIC_DRAW);
    },
    draw({L,cx,cy,k,co,si,v},s,im,w,h,d){
      gl.viewport(0,0,w,h);
      gl.uniform2f(loc.clipScale,2*L/w,-2*L/h);
      gl.uniform2f(loc.origin,s.x,s.y);
      gl.uniform2f(loc.pixelScale,k/im.width,k/im.height);
      gl.uniform2f(loc.offset,cx,cy);
      gl.uniformMatrix2fv(loc.rotation,false,[co,si,-si,co]);
      gl.uniform1f(loc.showEdges,s.edges?L/d:0);
      if(borderCount)gl.drawArrays(gl.LINES,count,borderCount);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
  };
}
// During software playback the prism stays still as the photo moves.
// Map each display pixel to the same small patch once, then sample only
// that patch on each frame. This avoids painting a large rotated photo
// separately into every reflection.
function makePlayback(c,frames,vertices,w,h,L){
  const patch=document.createElement('canvas');
  const start=vertices.length>4?-.5:0;
  const size=Math.ceil(1.5*L),stride=size+4;
  patch.width=patch.height=stride;
  const g=patch.getContext('2d',{willReadFrequently:true});
  const frame=c.createImageData(w,h),out=new Uint32Array(frame.data.buffer);
  const indices=new Uint32Array(w*h);
  const pad=2-start*size;
  for(const f of frames){
    const [a,b,u,q,dx,dy]=f.frame;
    const X=w/2+dx*L-.5,Y=h/2+dy*L-.5;
    const points=(f.local??vertices).map(([x,y])=>[X+(a*x+u*y)*L,Y+(b*x+q*y)*L]);
    const top=Math.max(0,Math.ceil(Math.min(...points.map(p=>p[1]))));
    const bottom=Math.min(h,Math.ceil(Math.max(...points.map(p=>p[1]))));
    for(let y=top;y<bottom;y++){
      let left=w,right=0;
      for(let i=0;i<points.length;i++){
        const [x1,y1]=points[i],[x2,y2]=points[(i+1)%points.length];
        if((y1<=y)===(y2<=y))continue;
        const x=x1+(x2-x1)*(y-y1)/(y2-y1);
        left=Math.min(left,x);right=Math.max(right,x);
      }
      const end=Math.min(w,right);
      for(let x=Math.max(0,Math.ceil(left));x<end;x++){
        const ix=Math.floor(pad+(a*(x-X)+b*(y-Y))*size/L);
        const iy=Math.floor(pad+(u*(x-X)+q*(y-Y))*size/L);
        indices[y*w+x]=iy*stride+ix;
      }
    }
  }
  return {w,h,paint(pattern,{cx,cy,k,X,Y},angle){
    pattern.setTransform(new DOMMatrix().translate(pad+cx*size,pad+cy*size).rotate(-angle).scale(size/k).translate(-X,-Y));
    g.fillStyle='#101010';g.fillRect(0,0,stride,stride);
    g.fillStyle=pattern;g.fillRect(0,0,stride,stride);
    const pixels=new Uint32Array(g.getImageData(0,0,stride,stride).data.buffer);
    for(let i=0;i<out.length;i++)out[i]=pixels[indices[i]];
    c.putImageData(frame,0,0);
  }};
}

function software(c){
  // Canvas fallback for systems with WebGL disabled.
  let frames,scale,pattern,playback;
  function texture(im){
    const surface=document.createElement('canvas');
    const {width:w,height:h}=im;
    surface.width=2*w;surface.height=2*h;
    const g=surface.getContext('2d');
    g.imageSmoothingQuality='high';
    for(const x of [-1,1])for(const y of [-1,1]){
      g.setTransform(x,0,0,y,x<0?surface.width:0,y<0?surface.height:0);
      g.drawImage(im,0,0,w,h);
    }
    return c.createPattern(surface,'repeat');
  }
  function outline(vertices,L){
    const path=new Path2D();
    vertices.forEach(([x,y],i)=>i?path.lineTo(x*L,y*L):path.moveTo(x*L,y*L));
    path.closePath();
    return path;
  }
  return {
    image(im){
      pattern=texture(im);
    },
    mesh(tiles,v){
      scale=0;
      frames=v.length>4?tiles:tiles.map(([a,b,z])=>{
        const A=b[0]-a[0],B=b[1]-a[1];
        return {frame:[A,B,(z[0]-a[0]-A*v[2][0])/v[2][1],(z[1]-a[1]-B*v[2][0])/v[2][1],...a]};
      });
    },
    draw(config,s,im,w,h,d,moving){
      const {L,cx,cy,k,v,X,Y}=config;
      if(scale!==L){
        playback=null;
        const whole=outline(v,L);
        for(const f of frames){
          f.path=f.boundary=whole;
          if(!f.local)continue;
          f.path=outline(f.local,L);
          f.boundary=new Path2D();
          for(const [[x,y],[X,Y]] of f.edges){
            f.boundary.moveTo(x*L,y*L);f.boundary.lineTo(X*L,Y*L);
          }
        }
        scale=L;
      }
      c.lineJoin='round';
      if(moving){
        if(playback?.w!==w||playback.h!==h)playback=makePlayback(c,frames,v,w,h,L);
        playback.paint(pattern,config,s.angle);
      }else{
        pattern.setTransform(new DOMMatrix().translate(cx*L,cy*L).rotate(-s.angle).scale(L/k).translate(-X,-Y));
        c.resetTransform();c.fillStyle='#101010';c.fillRect(0,0,w,h);
        c.fillStyle=c.strokeStyle=pattern;c.lineWidth=2;
        for(const {frame:[a,b,u,q,x,y],path} of frames){
          c.setTransform(a,b,u,q,w/2+x*L,h/2+y*L);
          c.stroke(path);c.fill(path);
        }
      }
      if(s.edges)for(const {frame:[a,b,u,q,x,y],boundary:path} of frames){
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
  return function render(s,im,w,h,d,moving=false) {
    if(!gl&&moving){
      const scale=Math.min(1,Math.sqrt(560000/(w*h)));
      w=Math.round(w*scale);h=Math.round(h*scale);d*=scale;
    }
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    if(im!==current){engine.image(im);current=im}
    const config=view(s,w,h,im), {L,v}=config;
    // Quantise the visible region upwards. Never limit the number of copies
    // to a fixed radius, including in panoramic full-screen windows.
    const cols=Math.ceil(w/L),rows=Math.ceil(h/L),key=s.prism+':'+cols+':'+rows;
    if(key!==last){
      const build=v.length>4?project:cover;
      engine.mesh(build(s.prism,cols,rows),v);last=key;
    }
    engine.draw(config,s,im,w,h,d,moving);
    return config;
  };
}
