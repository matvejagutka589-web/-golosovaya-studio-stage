// ARKit channels: deterministic emotional acting, no claim of audio lip sync.
const clamp=x=>Math.max(0,Math.min(1,x));
export function faceWeights(beat,mood,t,variant=0){
 const phase=(Number(variant)||0)*.71,glance=beat.gaze?.[0]??.06*Math.sin(t*1.8+phase),vertical=beat.gaze?.[1]??(mood==='focus'?.11:0),asym=beat.asymmetry??0,smile=clamp(beat.smile),fear=clamp(beat.surprise),sad=clamp(beat.sad),angry=clamp(beat.anger),blink=clamp(beat.blink),talk=clamp(beat.mouth);
 // Deterministic viseme motion avoids the rubber-jaw look of driving a single
 // mouth morph. It is deliberately audio-independent until phoneme timing is
 // available, but varies lips, jaw and cheeks at speech cadence.
 const round=.5+.5*Math.sin(t*11.1+phase),wide=.5+.5*Math.sin(t*7.7+phase*1.3),close=.5+.5*Math.sin(t*15.3+phase*.4);
 const jaw=clamp(Math.max(talk*(.62+.38*(1-close)),fear*.45));
 const out={jawOpen:jaw,jawForward:talk*.025*round,jawLeft:talk*Math.max(0,asym)*.035,jawRight:talk*Math.max(0,-asym)*.035,
  mouthFunnel:talk*(.06+.22*round),mouthPucker:talk*(.035+.15*round),mouthClose:talk*.16*close,
  mouthRollLower:talk*.08*close,mouthRollUpper:talk*.055*close,mouthShrugLower:talk*.055*(1-wide),mouthShrugUpper:talk*.045*wide,
  browInnerUp:Math.max(fear*.8,sad*.65),cheekPuff:talk*.018*round,noseSneerLeft:angry*.28,noseSneerRight:angry*.28};
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1,sideBlink=clamp(blink*(1+sign*.045*Math.sin(t*.91+phase)));
  out['eyeBlink'+side]=sideBlink;out['eyeWide'+side]=fear*.72*(1-sideBlink);out['eyeSquint'+side]=Math.max(smile*.28,angry*.35,sad*.14)*(1-sideBlink);
  out['mouthSmile'+side]=clamp(smile*(1+(side==='Left'?asym:-asym)));out['mouthFrown'+side]=sad*.72;out['mouthPress'+side]=angry*.42;out['mouthStretch'+side]=fear*.22;out['mouthDimple'+side]=smile*.25;
  out['mouthUpperUp'+side]=talk*(.06+.16*wide)+angry*.05;out['mouthLowerDown'+side]=talk*(.08+.22*(1-close))+sad*.04;
  out['cheekSquint'+side]=smile*.40;out['browDown'+side]=angry*.65;out['browOuterUp'+side]=Math.max(fear*.62,smile*.14);
  out['eyeLookUp'+side]=clamp(Math.max(0,-vertical)+fear*.06);out['eyeLookDown'+side]=clamp(Math.max(0,vertical));
  const inward=side==='Left'?glance:-glance;out['eyeLookIn'+side]=Math.max(0,inward);out['eyeLookOut'+side]=Math.max(0,-inward);
 }
 return out;
}
