// One renderer and one clock for the entire cast. Each button is a window onto
// a posed game model. The race and its postprocessing stay asleep while picking.
import * as THREE from 'three';
import { CHARACTERS, createCharacter, poseCharacter } from './assets/characters.js';

// Resting yaw, head tilt, sky, camera height above eyes, resting frame width.
const shots = {
  kai:   [ .21, -.10, '#fc8360',  .026, .77],
  momo:  [-.13,  .15, '#f55c91', -.041, .73],
  duke:  [ .25,  .05, '#11a999', -.024, .75],
  rikka: [-.27, -.13, '#8863d2',  .076, .85],
  bazza: [-.22, -.09, '#358bcf', -.055, .70],
  lani:  [ .24,  .14, '#cd649e', -.054, .71],
  tetsu: [-.23,  .01, '#517bc1',  .054, .81],
  yuzu:  [ .16, -.16, '#70b747', -.043, .74]
};

function sunset(yaw,color) {
  const sky=document.createElement('canvas');
  sky.width=sky.height=256;
  const ctx=sky.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,0,256);
  gradient.addColorStop(0,color);
  gradient.addColorStop(.69,'#ffe4ac');
  gradient.addColorStop(.695,'#55cac6');
  gradient.addColorStop(1,'#206aa3');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,256,256);
  ctx.fillStyle='#fff9ca80';
  ctx.beginPath(); ctx.arc(yaw>0?209:47,148,40,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff9ca99';
  for(let i=0;i<52;i++) ctx.fillRect((i*137)%256,179+(i*17)%53,4+(i*13)%31,1+i%2);
  const texture=new THREE.CanvasTexture(sky);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function makePerformer(driver) {
  const model=createCharacter(driver.id);
  const [yaw,roll,color,offset,width]=shots[driver.id];
  const rig=model.userData.rig;
  // Lower legs and shoes are outside even the widest greeting shot.
  rig.shinL.visible=rig.shinR.visible=false;
  // Lock the camera to the resting pose so the motion of the head stays visible.
  const anchor=rig.head.localToWorld(new THREE.Vector3(0,.15,0));
  const camera=new THREE.OrthographicCamera(-.5,.5,.5,-.5,.1,5);
  camera.position.set(0,anchor.y+offset,2);
  const scene=new THREE.Scene();
  scene.background=sunset(yaw,color);
  const key=new THREE.DirectionalLight(0xffedd0,2.24);
  key.position.set(-3,4,6);
  const rim=new THREE.DirectionalLight(0xffd6ac,3.6);
  rim.position.set(4,2,-4);
  scene.add(model,key,rim,new THREE.HemisphereLight(0xfffafd,0xffdec8,1.95));
  return {model,scene,camera,yaw,roll,width,offset,eyeY:anchor.y,weight:0};
}

export function animatePerformer(actor,t,dt,selected,age,aspect) {
  const {model,camera,yaw,roll,width,offset,eyeY}=actor;
  const rig=model.userData.rig;
  const phase=model.userData.phase;
  const beat=t*(1.85+.17*Math.sin(phase))+phase;
  const sway=Math.sin(beat);
  const turn=Math.sin(beat*.66);
  actor.weight+=((selected?1:0)-actor.weight)*(1-Math.exp(-10*dt));
  const w=actor.weight;
  const pop=selected ? Math.sin(Math.PI*Math.min(1,age/.62)) : 0;
  poseCharacter(model,'idle',t,{portrait:true,attention:w,beat});
  model.rotation.y=yaw*(1-.9*w)+.085*turn;
  rig.head.rotation.y+=.115*Math.sin(beat*.89)-yaw*.24*(1-w);
  rig.head.rotation.z+=roll+.045*sway;
  rig.head.rotation.x+=.045*Math.cos(beat);
  rig.hips.position.y+=.011*sway;
  switch(rig.id) {
    case 'kai':
      rig.head.rotation.x+=.16*w*Math.sin(beat*2)-.17*pop;
      rig.torso.rotation.z+=.06*turn;
      break;
    case 'momo':
      rig.hips.position.y+=.04*pop+.018*w*Math.sin(beat*2);
      rig.head.rotation.z+=.09*w*turn;
      break;
    case 'duke':
      rig.head.rotation.x-=.08+.18*pop;
      rig.torso.rotation.y+=.16*turn;
      rig.armL.rotation.z+=w*(.45+.12*sway);
      break;
    case 'rikka':
      rig.head.rotation.z-=.11*Math.sin(beat*1.4)+.17*pop;
      rig.head.rotation.x+=.13*w*Math.sin(beat*2.4);
      break;
    case 'bazza':
      rig.head.rotation.z+=.08*turn;
      rig.torso.rotation.z+=.07*sway;
      break;
    case 'lani':
      rig.head.rotation.z+=.12*turn-.21*pop;
      rig.torso.rotation.y-=.15*sway;
      break;
    case 'tetsu':
      rig.head.rotation.x+=.24*pop+.065*w*Math.sin(beat*1.25);
      rig.torso.rotation.y-=.14*turn;
      break;
    case 'yuzu':
      rig.hips.position.y+=.038*pop+.016*w*Math.cos(beat*2.5);
      rig.head.rotation.z+=.12*w*sway;
      break;
  }
  // Pull back as the selected driver greets the player.
  const span=width+(.99-width)*w;
  camera.position.y=eyeY+offset-.103*w;
  camera.zoom=1/span;
  camera.left=-aspect*.5;
  camera.right=aspect*.5;
  camera.updateProjectionMatrix();
}

// The CSS clip matches the rounded frames, including their gaps, without a
// second WebGL context or any readback of frames from the GPU.
function measure(canvas,tiles) {
  const sx=canvas.width/canvas.clientWidth, sy=canvas.height/canvas.clientHeight;
  let path='';
  const windows=tiles.map(tile=>{
    const {left:x,top:y,right:r,bottom:b,width,height}=tile.getBoundingClientRect();
    const d=parseFloat(getComputedStyle(tile).borderTopLeftRadius)||0;
    path+='M'+(x+d)+' '+y+' H'+(r-d)+' Q'+r+' '+y+' '+r+' '+(y+d)+
      ' V'+(b-d)+' Q'+r+' '+b+' '+(r-d)+' '+b+' H'+(x+d)+' Q'+x+' '+b+' '+x+' '+(b-d)+
      ' V'+(y+d)+' Q'+x+' '+y+' '+(x+d)+' '+y+' Z ';
    return [Math.floor(x*sx),canvas.height-Math.ceil(b*sy),Math.ceil(width*sx)+1,Math.ceil(height*sy)+1];
  });
  canvas.style.clipPath='path("'+path+'")';
  return windows;
}

export function createCastStage(renderer) {
  const canvas=renderer.domElement;
  let actors, windows, tiles, previous=-1, changed=0, last=0, clock=0;
  let dirty=true, limited=false;
  const fullSize=new THREE.Vector2();
  const observer=new ResizeObserver(()=>{dirty=true;});
  return {
    draw(now,ui) {
      if (document.hidden) return;
      if (!ui.pickingDriver) {
        if (tiles) {
          observer.disconnect();
          tiles=null;
          if (limited && canvas.width===limited.width && canvas.height===limited.height) {
            renderer.setSize(fullSize.x,fullSize.y,false);
          }
          limited=false;
          canvas.style.clipPath='';
          document.body.classList.remove('fr-picking');
          last=0; previous=-1;
        }
        return;
      }
      const index=ui.driverIndex;
      if (tiles!==ui.driverTiles) {
        actors ??= CHARACTERS.map(makePerformer);
        tiles=ui.driverTiles;
        document.body.classList.add('fr-picking');
        observer.disconnect();
        observer.observe(canvas);
        observer.observe(tiles[0]);
        dirty=true;
      }
      const dt=last ? Math.min((now-last)/1000,.1) : 1/30;
      if (!dirty && previous===index && dt<.032) return;
      last=now;
      clock+=dt;
      if (previous!==index) { changed=clock; previous=index; dirty=true; }
      if (dirty) {
        // Keep small tiles cheap on Retina displays. Leave the race target intact.
        if (!limited || canvas.width!==limited.width || canvas.height!==limited.height) {
          renderer.getSize(fullSize);
          const scale=Math.min(1,1080/fullSize.y,1920/fullSize.x);
          if (scale<1) {
            renderer.setSize(Math.round(fullSize.x*scale),Math.round(fullSize.y*scale),false);
            limited={width:canvas.width,height:canvas.height};
          } else limited=false;
        }
        windows=measure(canvas,tiles);
        dirty=false;
      }
      renderer.setRenderTarget(null);
      renderer.setScissorTest(true);
      try {
        actors.forEach((actor,i)=>{
          const [x,y,w,h]=windows[i];
          animatePerformer(actor,clock,dt,index===i,clock-changed,w/h);
          renderer.setViewport(x,y,w,h);
          renderer.setScissor(x,y,w,h);
          renderer.render(actor.scene,actor.camera);
        });
      } finally {
        renderer.setScissorTest(false);
        renderer.setViewport(0,0,canvas.width,canvas.height);
      }
    }
  };
}
