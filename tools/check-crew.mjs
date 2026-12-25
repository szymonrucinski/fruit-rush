import './dom-stub.mjs';
import { CHARACTERS, POSES, createCharacter, poseCharacter } from '../src/assets/characters.js';
import assert from 'node:assert/strict';
document.createElementNS=()=>({addEventListener(){},removeEventListener(){}});
for(const c of CHARACTERS){
  const model=createCharacter(c.id);
  model.traverse(o=>assert(!o.material?.userData.art));
  const face=model.userData.rig.face;
  assert(face.material.map.isCanvasTexture && !face.material.userData.art);
  const original=face.material, moods=new Set();
  const other=createCharacter(c.id);
  const seen=new Set();
  for(const pose of [...POSES,'idle','drive']){
    poseCharacter(model,pose,.37,{speed:1,steer:.44});
    model.updateMatrixWorld(true);
    assert(face.material.map.isCanvasTexture && face.material.vertexColors);
    assert.equal(other.userData.rig.face.material,original);
    moods.add(face.material);
    if (pose==='idle') assert.equal(face.material,original);
    if(model.userData.rig.greeting) assert.equal(model.userData.rig.greeting.hand.visible,pose==='idle');
    model.traverseVisible(o=>{
      assert(o.matrixWorld.elements.every(Number.isFinite));
      if(!o.geometry||seen.has(o.geometry))return;
      seen.add(o.geometry);
      const {position,color,normal}=o.geometry.attributes;
      assert.equal(position.count,color.count);
      assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    });
  }
  assert.equal(moods.size,3);
  console.log(c.name, POSES.length, 'poses OK');
}
