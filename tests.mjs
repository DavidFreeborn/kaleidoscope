import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chambers, tubes, reflect, cover, project, motion, view} from './optics.js';
import {defaultPrism,plates} from './gallery.js';
import {creditPNG} from './png.js';
const area=v=>v.reduce((s,[x,y],i)=>s+x*v[(i+1)%v.length][1]-y*v[(i+1)%v.length][0],0)/2;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
const rel=p=>new URL(p,import.meta.url);
for (let [name,v] of Object.entries(chambers)) {
  test(name+' shares vertices across mirrors and reverses orientation',()=>{
    assert.ok(v.length>=3);
    for(let i=0;i<v.length;i++){
      const r=reflect(v,i);
      near(area(v),-area(r));
      for(let j of [i,(i+1)%v.length])r[j].forEach((t,d)=>near(t,v[j][d]));
      reflect(r,i).forEach((p,j)=>p.forEach((t,d)=>near(t,v[j][d])));
    }
  });
  test(name+' covers a panoramic field without gaps or overlaps',()=>{
    const v=cover(name,30,5);
    for(let x=-14.9123;x<15;x+=.46)for(let y=-2.4361;y<2.5;y+=.31){
      const containing=v.filter(u=>{
        let signs=u.map(([a,b],i)=>{
          const [c,d]=u[(i+1)%u.length];return (x-a)*(d-b)-(y-b)*(c-a);
        });
        return signs.every(t=>t>0)||signs.every(t=>t<0);
      });
      assert.equal(containing.length,1);
    }
  });
}
// Independent reference: stay in one tube and change the direction
// at every mirror. The production algorithm unfolds the walls instead.
function trace(v,dx,dy) {
  let x=0,y=0;
  for(let bounce=0;bounce<120;bounce++){
    let t=1,nx,ny;
    v.forEach(([ax,ay],i)=>{
      const [bx,by]=v[(i+1)%v.length],len=Math.hypot(bx-ax,by-ay);
      const u=(by-ay)/len,w=(ax-bx)/len;
      const speed=u*dx+w*dy;
      if(speed<=0)return;
      const distance=(u*(ax-x)+w*(ay-y))/speed;
      if(distance<t){t=distance;nx=u;ny=w}
    });
    if(t===1)return [x+dx,y+dy];
    x+=t*dx;y+=t*dy;
    const normal=nx*dx+ny*dy;
    dx=(1-t)*(dx-2*normal*nx);dy=(1-t)*(dy-2*normal*ny);
  }
  assert.fail('The test ray did not reach the photograph');
}
for(const [name,v] of Object.entries(tubes)){
  test(name+' agrees with individual rays, including beyond the first ring',()=>{
    for(const [width,height] of [[7,9],[30,5]]){
      const parts=project(name,width,height);
      for(const {local,world,frame:[a,b,c,d,x,y]} of parts){
        near(Math.abs(a*d-b*c),1);
        for(let i=0;i<world.length;i++){
          const [u,t]=local[i];
          near(a*u+c*t+x,world[i][0]);near(b*u+d*t+y,world[i][1]);
        }
      }
      for(let x=-width/2+.00731;x<width/2;x+=.317)for(let y=-height/2+.01851;y<height/2;y+=.283){
        const visible=parts.filter(({world,frame:[a,b,c,d]})=>{
          const hand=Math.sign(a*d-b*c);
          return world.every(([u,t],i)=>{
            const [U,T]=world[(i+1)%world.length];
            return hand*((U-u)*(y-t)-(T-t)*(x-u))>=-1e-12;
          });
        });
        assert.equal(visible.length,1,JSON.stringify({x,y,name}));
        const [a,b,c,d,cx,cy]=visible[0].frame;
        const [u,t]=trace(v,x,y);
        near(u,a*(x-cx)+b*(y-cy));near(t,c*(x-cx)+d*(y-cy));
      }
    }
  });
}
test('Every photograph starts with an equilateral triangle',()=>{
  assert.equal(defaultPrism,'tri');
  for(const p of plates)assert.equal(p.prism,defaultPrism,p.id);
});
test('Tile size leaves the sampled patch fixed',()=>{
  for (const p of plates){
    let im={width:1400,height:850};
    assert.deepEqual(view(p,900,500,im).points,view({...p,size:24},500,900,im).points);
  }
});
test('The prism menu includes every closed shape and every preset fits its controls',()=>{
  const html=readFileSync(rel('index.html'),'utf8');
  const selector=html.split('<select id="prism">')[1].split('</select>')[0];
  const menu=Array.from(selector.matchAll(/<option value="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(menu,Object.keys({...chambers,...tubes}));
  for(const p of plates){
    assert.ok(menu.includes(p.prism));
    assert.ok(p.size>=17&&p.size<=75&&Number.isInteger(p.size));
    assert.ok(p.zoom>=.5&&p.zoom<=4);
    near(p.zoom*100,Math.round(p.zoom*100));
    const bytes=readFileSync(rel('images/'+p.id+'.webp'));
    if(bytes.subarray(12,16).toString()==='VP8 '){
      const width=bytes.readUInt16LE(26)&0x3fff,height=bytes.readUInt16LE(28)&0x3fff;
      for(const [x,y] of view(p,1024,768,{width,height}).points){
        assert.ok(x>=0&&x<=width&&y>=0&&y<=height,p.id+' starts outside the photo');
      }
    }
  }
});
test('Six paths start at the selected point and keep the centre on the image',()=>{
  const start={x:.045,y:.961,angle:332};
  const paths=['turn','drift','sweep','eight','orbit','spiral'];
  const states=new Set();
  for(let path of paths){
    assert.deepEqual(motion(path,start,0),start);
    for(let i=1;i<5000;i++){
      const {x,y,angle}=motion(path,start,i*.02);
      assert.ok(x>=0 && y>=0 && x<=1 && y<=1 && angle>=0 && angle<360);
    }
    states.add(JSON.stringify(motion(path,start,17)));
  }
  assert.equal(states.size,6);
});
test('All gallery images have credit, source link, thumbnail and PNG metadata', async()=>{
  assert.equal(plates.length,20);
  const html=readFileSync(rel('index.html'),'utf8');
  for(const p of plates){
    assert.ok(html.includes(p.source)&&html.includes(p.creator));
    for(const dir of ['thumbs','images'])assert.ok(existsSync(rel(dir+'/'+p.id+'.webp')));
    const blob=await creditPNG(new Blob([new Uint8Array(20)]),p);
    const str=await blob.text();
    for(let s of [p.source,p.creator,p.terms,p.licence])assert.ok(str.includes(s));
  }
});
test('The gallery, opening image and credits match',()=>{
  const html=readFileSync(rel('index.html'),'utf8');
  assert.equal(new Set(plates.map(p=>p.source)).size,plates.length);
  assert.equal(new Set(plates.map(p=>p.id)).size,plates.length);
  assert.ok(html.includes('href="images/'+plates[0].id+'.webp"'));
  assert.ok(html.includes('id="imageName" aria-live="polite">'+plates[0].title+'</h2>'));
  for(const p of plates){
    assert.ok((p.prism in chambers||p.prism in tubes) && p.x>0 && p.x<1 && p.y>0 && p.y<1);
    const line=html.split('\n').find(l=>l.includes(p.source));
    assert.ok(line.includes(p.creator)&&line.includes(p.terms)&&line.includes(p.licence));
    for(const dir of ['thumbs','images']){
      const bytes=readFileSync(rel(dir+'/'+p.id+'.webp'));
      assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    }
  }
  for(const m of html.matchAll(/aria-describedby="([^"]+)"/g)){
    for(const id of m[1].split(' '))assert.ok(html.includes('id="'+id+'"'));
  }
});
test('Only gallery exports include the source licence',async()=>{
  const blob=new Blob([new Uint8Array(20)]);
  assert.equal(await creditPNG(blob,{id:'local'}),blob);
  for(const p of plates){
    const description=await (await creditPNG(blob,p)).text();
    assert.ok(description.includes('Photograph and reflected pattern: '+p.terms+' '+p.licence));
    assert.ok(description.includes(p.original)&&description.includes(p.workTitle||p.original));
  }
});
