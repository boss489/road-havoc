import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { grandstandSites, roadClearance } from '../src/world.ts';
import { track } from '../src/track.ts';
import { ITEMS } from '../src/data.ts';
import { createItemModel, createItemEffect } from '../src/item-visuals.ts';

test('All grandstand corners stay behind the verge, including nearby shortcut lanes',()=>{
  assert.equal(grandstandSites.length,3);
  for(const site of grandstandSites){
    assert(roadClearance(site.x,site.z,site.radius)>1.5);
    for(const x of [-1.45,1.45])for(const z of [-3.5,3.5]){
      const wx=site.x+x*Math.cos(site.rotation)+z*Math.sin(site.rotation),wz=site.z-x*Math.sin(site.rotation)+z*Math.cos(site.rotation);
      assert(roadClearance(wx,wz)>1.5,'The rotated seating platform also clears the road');
    }
  }
  assert(roadClearance(80,31,3.8)<0,'The previous stand location is rejected');
  const a=track.shortcut[29],b=track.shortcut[30];
  assert(roadClearance((a.x+b.x)*.0125,(a.y+b.y)*.0125)<-1.5,'The middle of a shortcut segment is a driving lane');
});

test('All 14 pickup models have distinct, finite 3D geometry and bounded visual effects',()=>{
  const shapes=new Set<string>(),texture=new THREE.Texture();
  for(const item of ITEMS){
    const model=createItemModel(item),bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
    assert(size.toArray().every(n=>Number.isFinite(n)&&n>.1&&n<2),item);
    const geometry=(model.children[0] as THREE.Mesh).geometry;
    shapes.add(JSON.stringify([Array.from(geometry.attributes.position.array),Array.from(geometry.attributes.color.array)]));
    for(const type of ['item','pickup','explosion']){
      const fx=createItemEffect(item,type,.7,texture);assert(fx.object.children.length>0);
      for(const age of [0,.3,.9,1.1]){fx.animate(age);fx.object.updateMatrixWorld(true);fx.object.traverse(o=>{
        assert(o.matrixWorld.elements.every(Number.isFinite),`${item} ${type}`);
        if(o instanceof THREE.Mesh||o instanceof THREE.Sprite)assert(o.material.opacity>=0&&o.material.opacity<=1);
      });}
    }
  }
  assert.equal(shapes.size,14);
});
