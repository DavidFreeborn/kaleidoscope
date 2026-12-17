// The five reflection tilings use the base of the chamber as one unit.
const half = Math.sqrt(3) / 2;
export const chambers = {
  tri: [[0,0],[1,0],[.5,half]],
  sq: [[0,0],[1,0],[0,1]],
  hex: [[0,0],[1,0],[0,1/Math.sqrt(3)]],
  square: [[0,0],[1,0],[1,1],[0,1]],
  rect: [[0,0],[1,0],[1,2/3],[0,2/3]]
};
// Larger regular prisms use the diameter of their circumcircle. The eye
// lies on the central axis, so the projection of that axis is the origin.
function regular(n,rotation=-Math.PI/2){
  return Array.from({length:n},(_,i)=>{
    const angle=rotation+i*2*Math.PI/n;
    return [.5*Math.cos(angle),.5*Math.sin(angle)];
  });
}
export const tubes={
  pentagon:regular(5), hexagon:regular(6,0),
  heptagon:regular(7), octagon:regular(8,Math.PI/8)
};
export function centre(vertices) {
  return [0,1].map(d=>vertices.reduce((s,p)=>s+p[d],0)/vertices.length);
}
export function reflect(vertices, i) {
  const a=vertices[i], b=vertices[(i+1)%vertices.length];
  const dx=b[0]-a[0], dy=b[1]-a[1];
  return vertices.map(([x,y])=>{
    const t=((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy);
    return [2*(a[0]+t*dx)-x,2*(a[1]+t*dy)-y];
  });
}
// Vertices retain their original indices. The texture therefore reverses
// handedness at every crossing, even after a long sequence of reflections.
export function cover(shape, width, height) {
  // Put the 30° vertex of the scalene triangle at the centre of the screen.
  const first=chambers[shape].map(([x,y])=>[x-(shape==='hex'?1:0),y]);
  const queue=[first], tiles=[], seen=new Set();
  for (let v of queue) {
    const [x,y]=centre(v);
    if(Math.abs(x)>width/2+1.5 || Math.abs(y)>height/2+1.5)continue;
    const id=Math.round(x*1e5)+','+Math.round(y*1e5);
    if(seen.has(id))continue;
    seen.add(id);
    tiles.push(v);
    for(let i=0;i<v.length;i++)queue.push(reflect(v,i));
  }
  return tiles;
}

const cross=([x,y],[u,v])=>x*v-y*u;
const between=([x,y],[u,v],t)=>[x+(u-x)*t,y+(v-y)*t];
function clipPolygon(poly,side){
  const result=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],s=side(a),t=side(b);
    if(s>=0)result.push(a);
    if(s*t<0)result.push(between(a,b,s/(s-t)));
  }
  return result;
}
function visibleEdge(a,b,planes){
  let lo=0,hi=1;
  for(const side of planes){
    const x=side(a),y=side(b);
    if(x<0 && y<0)return;
    if(x<0)lo=Math.max(lo,x/(x-y));
    if(y<0)hi=Math.min(hi,x/(x-y));
    if(lo>=hi)return;
  }
  const u=between(a,b,lo),v=between(a,b,hi);
  if(cross(u,v)>1e-10)return [u,v];
}

// Unfold each ray into a straight line from the centre. A reflected copy
// is visible only inside the angle subtended by the mirror we crossed.
// Clipping to that angle distinguishes paths on either side of a corner,
// even when the unfolded polygons would overlap or share a centre.
export function project(shape,width,height){
  const base=tubes[shape],copies=[];
  const viewport=[p=>width/2+p[0],p=>width/2-p[0],p=>height/2+p[1],p=>height/2-p[1]];
  const pending=[{v:base,hand:1,sector:[]}];
  while(pending.length){
    const {v,hand,sector}=pending.pop();
    const world=sector.reduce(clipPolygon,v);
    // The first vertex fixes the rotation. The number of reflections
    // fixes the handedness. Invert this rigid motion to sample the photo.
    const [cx,cy]=centre(v),x=v[0][0]-cx,y=v[0][1]-cy;
    const [u,t]=base[0],a=4*(x*u+hand*y*t),b=4*(y*u-hand*x*t);
    const c=-hand*b,d=hand*a;
    const local=([X,Y])=>[a*(X-cx)+b*(Y-cy),c*(X-cx)+d*(Y-cy)];
    const edges=[],planes=sector.concat(viewport);
    for(let i=0;i<v.length;i++){
      let A=v[i],B=v[(i+1)%v.length];
      if(hand<0)[A,B]=[B,A];
      if(cross(A,B)<=1e-10)continue; // This face cannot be an exit.
      const edge=visibleEdge(A,B,planes);
      if(!edge)continue;
      const [left,right]=edge;
      edges.push(edge.map(local));
      pending.push({v:reflect(v,i),hand:-hand,sector:[p=>cross(left,p),p=>cross(p,right)]});
    }
    copies.push({world,local:world.map(local),frame:[a,b,c,d,cx,cy],edges});
  }
  return copies;
}
export function view(s,w,h,img) {
  const v=chambers[s.prism]??tubes[s.prism], [cx,cy]=centre(v), L=Math.min(w,h)*s.size/100;
  const k=.64*Math.min(img.width,img.height)/s.zoom;
  const r=s.angle*Math.PI/180, co=Math.cos(r), si=Math.sin(r);
  const X=s.x*img.width, Y=s.y*img.height;
  function fromTile(u,v){
    return [X+k*((u-cx)*co-(v-cy)*si),Y+k*((u-cx)*si+(v-cy)*co)];
  }
  return {L,v,k,cx,cy,X,Y,co,si,points:v.map(p=>fromTile(...p))};
}
// A smooth change of path starts at the current position. The speed slider
// scales time, so adjusting it does not change the track or reset its phase.
export function motion(path,start,t) {
  const {sin,cos,PI}=Math;
  let a=t*.39, x=.5, y=.5, r=0;
  switch(path) {
    case 'drift':
      x+=.29*sin(.67*a)+.115*sin(1.53*a+.8);
      y+=.24*sin(.88*a+.3)+.14*cos(1.29*a+1.5);
      r=8*t+18*sin(.63*a);
      break;
    case 'orbit': x+=.31*cos(a);y+=.31*sin(a);break;
    case 'eight': x+=.36*sin(a);y+=.24*sin(2*a);break;
    case 'sweep': x+=.40*sin(a);y+=.32*sin(.23*a);break;
    case 'spiral': {
      const radius=.19*(1-cos(.32*a));
      x+=radius*cos(1.6*a);y+=radius*sin(1.6*a);r=-12*t;break;
    }
    case 'turn': x=start.x;y=start.y;r=180*a/PI;break;
  }
  const q=1-Math.exp(-.65*t);
  return {x:start.x+(x-start.x)*q,y:start.y+(y-start.y)*q,angle:((start.angle+r)%360+360)%360};
}
