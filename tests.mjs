import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chambers, reflect, cover, motion, view} from './optics.js';
import {plates} from './gallery.js';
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
test('Tile size leaves the sampled patch fixed',()=>{
  for (const p of plates){
    let im={width:1400,height:850};
    assert.deepEqual(view(p,900,500,im).points,view({...p,size:24},500,900,im).points);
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
  assert.equal(plates.length,15);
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
    assert.ok(p.prism in chambers && p.x>0 && p.x<1 && p.y>0 && p.y<1);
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
