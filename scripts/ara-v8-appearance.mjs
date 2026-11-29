// Authored MakeHuman hair adapted to the exact Ara Head bind coordinate system.
export function attachAraHair(root,hair){
 const head=root.getObjectByName('Head');if(!head?.isBone)throw Error('Ara Head bone missing');
 const old=[];root.traverse(o=>{if(o.isMesh&&o.material?.name==='Hair')old.push(o);});
 if(!old.length)throw Error('Ara original hair mesh missing');
 let meshes=0;hair.traverse(o=>{if(o.isSkinnedMesh)throw Error('Expected rigid head-local hair');if(o.isMesh){meshes++;o.castShadow=true;o.receiveShadow=true;const materials=Array.isArray(o.material)?o.material:[o.material];for(const m of materials){m.roughness=.78;m.envMapIntensity=.28;m.metalness=0;}}});
 if(!meshes)throw Error('Empty replacement hair');
 head.add(hair);for(const o of old)o.visible=false;root.updateMatrixWorld(true);return hair;
}
