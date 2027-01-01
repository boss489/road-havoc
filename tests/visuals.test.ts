import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import sharp from 'sharp';
import { grandstandSites, roadClearance } from '../src/world.ts';
import { track } from '../src/track.ts';
import { CIRCUITS } from '../src/circuits.ts';
import { ITEMS } from '../src/data.ts';
import { createItemModel, createItemEffect } from '../src/item-visuals.ts';
import { markInstanceUpdates } from '../src/instance-updates.ts';

test('Inactive effects skip GPU updates and packed effects upload only visible slots',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),400);
  mesh.count=0;
  markInstanceUpdates(mesh);
  assert.equal(mesh.instanceMatrix.version,0);
  mesh.setColorAt(0,new THREE.Color('white'));
  mesh.count=7;
  markInstanceUpdates(mesh);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:0,count:7*16}]);
  assert.deepEqual(mesh.instanceColor!.updateRanges,[{start:0,count:7*3}]);
  for(const attribute of [mesh.instanceMatrix,mesh.instanceColor!]){
    assert.equal(attribute.version,1);
    attribute.clearUpdateRanges();
  }
  mesh.count=0;
  markInstanceUpdates(mesh);
  assert.equal(mesh.instanceMatrix.version,1);
  assert.equal(mesh.instanceColor!.version,1);
});

test('Skid updates preserve older marks and include both ends of the ring after wrap',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),1200);
  mesh.setColorAt(0,new THREE.Color('white'));
  markInstanceUpdates(mesh,2398,6);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:1198*16,count:2*16},{start:0,count:4*16}]);
  assert.deepEqual(mesh.instanceColor!.updateRanges,[{start:1198*3,count:2*3},{start:0,count:4*3}]);
  for(const attribute of [mesh.instanceMatrix,mesh.instanceColor!])attribute.clearUpdateRanges();
  markInstanceUpdates(mesh,2404,0);
  assert.equal(mesh.instanceMatrix.version,1);
  assert.equal(mesh.instanceColor!.version,1);
  markInstanceUpdates(mesh,2404,2);
  assert.deepEqual(mesh.instanceMatrix.updateRanges,[{start:4*16,count:2*16}]);
  assert.deepEqual(mesh.instanceColor!.updateRanges,[{start:4*3,count:2*3}]);
});

test('The eight coastal landmark frames retain detail and transparent padding',async()=>{
  const {data,info}=await sharp('public/assets/environment-details.webp').ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,4096);assert.equal(info.height,512);
  for(let frame=0;frame<8;frame++){
    let opaque=0;
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){
      const alpha=data[(y*info.width+frame*512+x)*4+3];
      if(x<8||x>=504||y<8||y>=504)assert.equal(alpha,0,'Padding prevents neighboring sprites bleeding through mipmaps');
      if(alpha>240)opaque++;
    }
    assert(opaque>512*512*.25,'Each landmark contains a substantial opaque illustration');
  }
});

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

test('Each circuit has a distinct, decodable widescreen Tour illustration',async()=>{
  const thumbnails:Buffer[]=[];
  for(const c of CIRCUITS){
    const slug=c.name.toLowerCase().replaceAll(' ','-');
    const poster=sharp('public/assets/tour/'+slug+'.webp');
    const {width,height,format}=await poster.metadata();
    assert.equal(format,'webp');
    assert(width>=900&&height>=540&&width>height,c.name);
    // Compare decoded thumbnails so re-encoding a duplicate cannot pass.
    const current=await poster.resize(24,15).removeAlpha().raw().toBuffer();
    thumbnails.forEach((other,i)=>{
      const delta=current.reduce((sum,value,j)=>sum+Math.abs(value-other[j]),0);
      assert(delta/current.length>10,c.name+' looks too similar to '+CIRCUITS[i].name);
    });
    thumbnails.push(current);
  }
});
