import {defaultPrism,plates} from './gallery.js?v=6';
import {motion} from './optics.js?v=5';
import {createRenderer} from './render.js?v=5';
import {creditPNG} from './png.js?v=3';

const $=id=>document.getElementById(id);
const art=$('art'), src=$('source'), stage=$('stage'), panel=document.querySelector('aside');
const option=['prism','size','zoom','angle','speed','path','edges'];
const prisms=Array.from($('prism').options,option=>option.value);
const initial={speed:2,path:'drift',edges:false};
const clamp=x=>Math.min(1,Math.max(0,x));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const compact=matchMedia('(max-width:800px),(max-height:610px)');
let plate, im, custom, request=0, state, sample, grab, errorTimer, resizeFrame;
const thumbnail=document.createElement('canvas');
let playing=false, baseline, elapsed, previous, frame, idle;
let render=createRenderer(art);
function status(text,temporary=false) {
  clearTimeout(errorTimer);$('message').textContent=text;
  if(temporary)errorTimer=setTimeout(()=>status(''),4200);
}
function sync() {
  for(const id of option) {
    if(id==='edges')$(id).checked=state.edges;
    else $(id).value=id==='angle'?Math.round(state.angle):state[id];
  }
  $('extent').textContent=state.size+'%';
  $('power').textContent=+state.zoom.toFixed(2)+'×';
  $('velocity').textContent=state.speed+'×';
  $('degrees').textContent=Math.round(state.angle)+'°';
  const shape=$('prism').selectedOptions[0].textContent;
  art.setAttribute('aria-label',plate.title+' · Reflections in a prism · '+shape);
}
function drawSource(points){
  if(!src.clientWidth||!src.clientHeight)return;
  const r=Math.min(2,devicePixelRatio);
  const w=Math.round(src.clientWidth*r),h=Math.round(src.clientHeight*r);
  if(src.width!==w||src.height!==h){src.width=w;src.height=h}
  const c=src.getContext('2d');
  const s=Math.min(w/im.width,h/im.height);
  const W=s*im.width,H=s*im.height, X=(w-W)/2,Y=(h-H)/2;
  sample={X:X/r,Y:Y/r,W:W/r,H:H/r};
  c.resetTransform();c.fillStyle='#fff';c.fillRect(0,0,w,h);
  c.drawImage(thumbnail,X,Y,W,H);
  c.save();c.beginPath();c.rect(X,Y,W,H);c.clip();
  const p=new Path2D();
  points.forEach(([x,y],i)=>i?p.lineTo(X+x*s,Y+y*s):p.moveTo(X+x*s,Y+y*s));
  p.closePath();const outside=new Path2D(p);outside.rect(X,Y,W,H);
  c.fillStyle='rgba(0,0,0,.35)';c.fill(outside,'evenodd');
  c.strokeStyle='#141414';c.lineWidth=r*3;c.stroke(p);
  c.lineWidth=r*1.6;c.strokeStyle='white';c.stroke(p);
  c.beginPath();c.arc(X+W*state.x,Y+H*state.y,3*r,0,Math.PI*2);
  c.fillStyle='white';c.fill();c.strokeStyle='#242424';c.lineWidth=r;c.stroke();
  c.restore();
}
function draw(){
  if(!im||!stage.clientWidth||!stage.clientHeight)return;
  const w=stage.clientWidth,h=stage.clientHeight;
  const r=Math.min(2,devicePixelRatio,4096/Math.max(w,h),Math.sqrt((playing?3300000:8500000)/(w*h)));
  const config=render(state,im,Math.round(w*r),Math.round(h*r),r,playing);
  drawSource(config.points);
}
function schedule(){
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(draw);
}
new ResizeObserver(schedule).observe(stage);
new ResizeObserver(schedule).observe(src);
window.addEventListener('resize',schedule);
art.addEventListener('webglcontextlost',e=>{e.preventDefault();play(false);status('Waiting for the graphics device…')});
art.addEventListener('webglcontextrestored',()=>{render=createRenderer(art);status('');draw()});

function startPath(){
  baseline={x:state.x,y:state.y,angle:state.angle};elapsed=0;previous=performance.now();
}
function tick(now){
  if(!playing)return;
  const dt=Math.max(0,Math.min(.1,(now-previous)/1000));
  previous=now;
  if(!grab&&!document.hidden){
    elapsed+=dt*state.speed;
    Object.assign(state,motion(state.path,baseline,elapsed));
    const a=Math.round(state.angle);
    if(+$('angle').value!==a){$('angle').value=a;$('degrees').textContent=a+'°'}
    draw();
  }
  frame=requestAnimationFrame(tick);
}
function play(on){
  if(!im)return;
  cancelAnimationFrame(frame);
  playing=on;
  $('play').textContent=$('playFull').textContent=playing?'Pause':'Play';
  if(on){previous=performance.now();frame=requestAnimationFrame(tick)}else draw();
}
reduced.addEventListener('change',e=>{if(e.matches)play(false)});
$('play').onclick=$('playFull').onclick=()=>play(!playing);
function reset(stop=true,prism=defaultPrism){
  if(!plate)return;
  if(stop)play(false);
  const {x,y,angle,zoom,size}=plate;
  const run=playing?{path:state.path,speed:state.speed,edges:state.edges}:{};
  state={x,y,angle,zoom,prism,size,...initial,...run};
  startPath();sync();draw();
}
$('reset').onclick=$('compactReset').onclick=()=>reset();
$('shuffle').onclick=()=>{
  if(!im)return;
  const rand=Math.random;
  Object.assign(state,{x:.16+.68*rand(),y:.16+.68*rand(),angle:Math.floor(360*rand()),
    prism:prisms[Math.floor(rand()*prisms.length)],
    size:25+Math.floor(31*rand()),zoom:Math.round((.72+rand()*1.13)*100)/100});
  startPath();sync();draw();
};
for(const id of option){
  const control=$(id);
  control.oninput=()=>{
    if(!state)return;
    state[id]=control.type==='checkbox'?control.checked:control.type==='range'?+control.value:control.value;
    if(id==='angle'||id==='path')startPath();
    sync();draw();
  };
}
function switchPanel(which){
  panel.classList.toggle('mirrors',which);
  $('pick').setAttribute('aria-pressed',!which);
  $('adjust').setAttribute('aria-pressed',which);
  schedule();
}
$('pick').onclick=()=>switchPanel(false);
$('adjust').onclick=()=>switchPanel(true);
function choose(p,image) {
  plate=p;im=image;
  // Only the outline changes from frame to frame in the source view.
  const scale=Math.min(1,850/Math.max(im.width,im.height));
  thumbnail.width=Math.max(1,Math.round(im.width*scale));
  thumbnail.height=Math.max(1,Math.round(im.height*scale));
  const g=thumbnail.getContext('2d');
  g.imageSmoothingQuality='high';
  g.drawImage(im,0,0,thumbnail.width,thumbnail.height);
  $('imageName').textContent=p.title;
  src.setAttribute('aria-label',p.title+'. '+p.description);
  for(const b of $('gallery').children)b.setAttribute('aria-pressed',b.dataset.id===p.id);
  $('local').hidden=!custom||p===custom;
  if(compact.matches)switchPanel(false);
  status('');reset(false,p.prism);
}
async function choosePreset(p){
  const task=++request;
  const photo=new Image();
  photo.src='images/'+p.id+'.webp';
  try{
    await photo.decode();
    if(task===request)choose(p,photo);
  }catch(e){if(task===request)status('This photograph could not be loaded. Choose another or open a local image.',true)}
}
for(const p of plates){
  const b=document.createElement('button'),preview=new Image();
  b.className='thumb';b.title=p.title;b.dataset.id=p.id;b.setAttribute('aria-label',p.title);
  preview.alt='';preview.src='thumbs/'+p.id+'.webp';
  b.append(preview);b.onclick=()=>choosePreset(p);$('gallery').append(b);
}
async function openFile(file){
  if(!file)return;
  const task=++request;
  const photo=new Image(), url=URL.createObjectURL(file);
  try{
    photo.src=url;await photo.decode();
    if(task!==request)return;
    const k=Math.min(1,2560/Math.max(photo.naturalWidth,photo.naturalHeight));
    const surface=document.createElement('canvas');
    surface.width=Math.max(1,Math.round(photo.naturalWidth*k));surface.height=Math.max(1,Math.round(photo.naturalHeight*k));
    const ctx=surface.getContext('2d');
    ctx.drawImage(photo,0,0,surface.width,surface.height);
    ctx.getImageData(0,0,1,1);
    custom={title:'Your image',description:'Local image, '+surface.width+' by '+surface.height+' pixels.',id:'local',
      x:.5,y:.5,angle:0,zoom:1,prism:defaultPrism,size:40,image:surface};
    choose(custom,surface);
  }catch(e){if(task===request)status('Could not open this file. Try a JPEG, PNG or WebP image.',true)}
  finally{URL.revokeObjectURL(url)}
}
$('local').onclick=()=>{request++;choose(custom,custom.image)};
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};
window.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over')});
window.addEventListener('dragleave',()=>document.body.classList.remove('over'));
window.addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('over');openFile(e.dataTransfer.files[0])});
window.addEventListener('paste',e=>openFile([...e.clipboardData.files].find(f=>f.type.startsWith('image/'))));

function move(e){
  if(!grab||grab.id!==e.pointerId)return;
  if(grab.el===src&&sample){
    const b=src.getBoundingClientRect();
    state.x=clamp((e.clientX-b.left-sample.X)/sample.W);
    state.y=clamp((e.clientY-b.top-sample.Y)/sample.H);
  }else{
    const scale=.64*Math.min(im.width,im.height)/(Math.min(art.clientWidth,art.clientHeight)*state.size*.01*state.zoom);
    state.x=clamp(grab.x+scale*(e.clientX-grab.u)/im.width);
    state.y=clamp(grab.y+scale*(e.clientY-grab.v)/im.height);
  }
  startPath();draw();
}
for(const el of [art,src]){
  el.onpointerdown=e=>{
    if(!im||!e.isPrimary||e.button!==0)return;
    el.setPointerCapture(e.pointerId);grab={el,id:e.pointerId,u:e.clientX,v:e.clientY,x:state.x,y:state.y};move(e);
  };
  el.onpointermove=move;
  el.onlostpointercapture=()=>{grab=null};
}
function reveal(){
  clearTimeout(idle);stage.classList.remove('quiet');
  if(document.fullscreenElement||stage.classList.contains('big'))idle=setTimeout(()=>stage.classList.add('quiet'),2400);
}
stage.addEventListener('pointermove',reveal);
stage.addEventListener('pointerdown',reveal);
$('full').onclick=async()=>{
  try{await stage.requestFullscreen()}catch{stage.classList.add('big')}
  art.focus({preventScroll:true});reveal();schedule();
};
function closeFull(){
  if(document.fullscreenElement)document.exitFullscreen();
  stage.classList.remove('big','quiet');clearTimeout(idle);$('full').focus({preventScroll:true});schedule();
}
$('exit').onclick=closeFull;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement){stage.classList.remove('quiet');clearTimeout(idle)}schedule()});
window.onkeydown=e=>{
  if(!im||e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.key==='Escape'&&stage.classList.contains('big'))closeFull();
  if(![art,src,document.body].includes(e.target))return;
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)play(!playing)}
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(delta){
    e.preventDefault();const step=e.shiftKey ? .055 : .01;
    state.x=clamp(state.x+delta[0]*step);state.y=clamp(state.y+delta[1]*step);startPath();draw();
  }
};
$('save').onclick=async()=>{
  if(!im)return;
  const button=$('save'),p=plate;
  button.disabled=true;
  try{
    const w=stage.clientWidth,h=stage.clientHeight,d=3840/Math.max(w,h);
    render(state,im,Math.round(w*d),Math.round(h*d),d);
    const png=new Promise(resolve=>art.toBlob(resolve,'image/png'));
    draw();
    const blob=await creditPNG(await png,p);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='kaleidoscope-'+p.id+'.png';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }catch(e){status('The browser could not save a PNG. Try a smaller source image.',true);draw()}
  finally{button.disabled=false}
};
$('method').ontoggle=()=>{
  if($('method').open){
    play(false);
    $('method').scrollIntoView({block:'start'});
  }
};
const params=new URLSearchParams(location.search);
const first=plates.find(p=>p.id===params.get('image'))??plates[0];
const shape=params.get('prism');
choosePreset(prisms.includes(shape)?{...first,prism:shape}:first);
