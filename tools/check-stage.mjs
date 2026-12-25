import './dom-stub.mjs';
import assert from 'node:assert/strict';
import {CHARACTERS} from '../src/assets/characters.js';
import {makePerformer,animatePerformer} from '../src/portraits.js';

for(const driver of CHARACTERS) {
  const actor=makePerformer(driver);
  const {model,camera}=actor;
  const rig=model.userData.rig;
  const materials=new Set();
  let maxTurn=0, high=-Infinity, low=Infinity;
  for(let i=0;i<240;i++) {
    const t=i/30;
    animatePerformer(actor,t,1/30,i>=90 && i<180,(i-90)/30,1.03);
    model.updateMatrixWorld(true);
    materials.add(rig.face.material);
    assert(rig.face.material.map.isCanvasTexture);
    assert(camera.projectionMatrix.elements.every(Number.isFinite));
    model.traverseVisible(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
    high=Math.max(high,rig.head.rotation.y);
    low=Math.min(low,rig.head.rotation.y);
    if(i===150) assert(actor.weight>.99);
    if(i===239) assert(actor.weight<.01);
  }
  assert(high-low>.15);
  assert.equal(materials.size,driver.face.shades ? 1 : 2);
  console.log(driver.name,'live pose, focus, blink and reset OK');
}
