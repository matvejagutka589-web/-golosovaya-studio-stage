import {chooseAraCamera,createOutdoorGeometryCheck} from '../vendor/ara-pilot/runtime/camera-v17.mjs';
function checks(choose,createOutdoorGeometryCheck){
 let n=0;const ok=(v,l)=>{if(!v)throw Error(l);n++};
 const actor=(x,z)=>({head:[x,1.567,z],hip:[x,.9,z],foot:[x,0,z],front:[0,0,1]});
 const a=[actor(-1.362,.934),actor(.5,.1)],big={min:[-10,-1,-10],max:[10,8,10]},obstacles=Array.from({length:12},()=>({...big}));
 let failed=false;try{choose(a,'portrait',0,9/16,null,obstacles)}catch(e){failed=/no safe camera/.test(e.message)}ok(failed,'same outdoor failure without mesh data');
 let calls=0;obstacles.preciseGeometry=p=>{calls++;return p.position[2]>a[0].head[2]+.8};
 const p=choose(a,'portrait',0,9/16,null,obstacles);
 ok(p.cameraRescue==='outdoor-mesh-verified'&&p.accepted,'mesh verifier invoked');ok(calls>0&&calls<=216,'bounded');
 calls=0;const again=choose(a,'portrait',0,9/16,null,obstacles);
 ok(calls===1&&JSON.stringify(p.position)===JSON.stringify(again.position),'validated cached camera');
 const solid=Array.from({length:12},()=>({...big}));solid.preciseGeometry=()=>false;
 failed=false;try{choose(a,'portrait',0,9/16,null,solid)}catch(e){failed=/camera2/.test(e.message)}ok(failed,'solid not ignored');
 let blocked=false,rayCalls=0;
 class V{fromArray(a){this.a=a.slice();return this;}toArray(){return this.a||[0,0,0]}}
 class Box{setFromObject(){this.min=new V().fromArray([-10,-1,-10]);this.max=new V().fromArray([10,8,10]);return this;}isEmpty(){return false;}}
 class Ray{constructor(){this.ray={intersectsBox:()=>true}}set(o,d){this.o=o.a.slice();this.d=d.a.slice()}intersectObjects(ms,recursive){rayCalls++;if(ms[0].material.side!==2||recursive!==false)throw Error('raycast contract');return blocked?[{distance:.1}]:[]}}
 const T={Vector3:V,Box3:Box,Raycaster:Ray,DoubleSide:2};
 const material={side:0},mesh={isMesh:true,geometry:{attributes:{position:{}}},material,visible:true},prop={traverse(fn){fn(mesh)}};mesh.parent=prop;
 const verify=createOutdoorGeometryCheck(T,[prop]);ok(typeof verify==='function','geometry built');
 ok(verify(p,a)&&rayCalls===7&&material.side===0,'clear path and six near checks, side restored');
 blocked=true;ok(!verify(p,a)&&material.side===0,'obstruction rejected');
 ok(createOutdoorGeometryCheck(T,[{traverse(){}}])===null,'unknown geometry not ignored');
 ok(!verify({...p,position:[0,.01,0]},a),'below feet rejected');
 return n;
}
console.log('PASS V46 camera2 '+checks(chooseAraCamera,createOutdoorGeometryCheck)+' outdoor regression assertions; mock geometry, no actual forest render');
