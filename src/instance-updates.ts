import type { BufferAttribute, InstancedMesh } from 'three';

// Particles are packed from slot zero, while skid marks append to a ring.
// Three takes component offsets, so matrices and colors have different strides.
function markRange(attribute:BufferAttribute,first:number,count:number){
  const start=count>=attribute.count?0:first%attribute.count;
  count=Math.min(count,attribute.count);
  const tail=Math.min(count,attribute.count-start);
  attribute.addUpdateRange(start*attribute.itemSize,tail*attribute.itemSize);
  if(count>tail)attribute.addUpdateRange(0,(count-tail)*attribute.itemSize);
  attribute.needsUpdate=true;
}

export function markInstanceUpdates(mesh:InstancedMesh,first=0,count=mesh.count){
  if(!count)return;
  markRange(mesh.instanceMatrix,first,count);
  if(mesh.instanceColor)markRange(mesh.instanceColor,first,count);
}
