// ARKit channels: deterministic emotional acting, no claim of audio lip sync.
const clamp=x=>Math.max(0,Math.min(1,x));
export function faceWeights(beat,mood,t,variant=0){
 const phase=(Number(variant)||0)*.71,glance=beat.gaze?.[0]??.06*Math.sin(t*1.8+phase),vertical=beat.gaze?.[1]??(mood==='focus'?.11:0),asym=beat.asymmetry??0,smile=clamp(beat.smile),fear=clamp(beat.surprise),sad=clamp(beat.sad),angry=clamp(beat.anger),blink=clamp(beat.blink),talk=clamp(beat.mouth);
 const out={jawOpen:clamp(Math.max(talk,fear*.45)),mouthFunnel:talk*.18,mouthPucker:talk*.10,mouthClose:talk*.12,browInnerUp:Math.max(fear*.8,sad*.65),cheekPuff:0,noseSneerLeft:angry*.28,noseSneerRight:angry*.28};
 for(const side of ['Left','Right']){
  out['eyeBlink'+side]=blink;out['eyeWide'+side]=fear*.72*(1-blink);out['eyeSquint'+side]=Math.max(smile*.24,angry*.35,sad*.14)*(1-blink);
  out['mouthSmile'+side]=clamp(smile*(1+(side==='Left'?asym:-asym)));out['mouthFrown'+side]=sad*.72;out['mouthPress'+side]=angry*.42;out['mouthStretch'+side]=fear*.22;out['mouthDimple'+side]=smile*.25;
  out['cheekSquint'+side]=smile*.40;out['browDown'+side]=angry*.65;out['browOuterUp'+side]=Math.max(fear*.62,smile*.14);
  out['eyeLookUp'+side]=clamp(Math.max(0,-vertical)+fear*.06);out['eyeLookDown'+side]=clamp(Math.max(0,vertical));
  const inward=side==='Left'?glance:-glance;out['eyeLookIn'+side]=Math.max(0,inward);out['eyeLookOut'+side]=Math.max(0,-inward);
 }
 return out;
}
