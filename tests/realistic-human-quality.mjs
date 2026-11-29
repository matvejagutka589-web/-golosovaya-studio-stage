import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {actorMaterialProfile} from '../video-editor-src/studio-cinema-light.mjs';
import {faceWeights} from '../video-editor-src/studio-face.mjs';

const head=actorMaterialProfile('Body','office',true,true,'m020_head');
const body=actorMaterialProfile('Body','office',true,true,'m020_body');
const hair=actorMaterialProfile('Hair','office',false,true,'m020_opacity');
assert.equal(head.kind,'skin-head');
assert.equal(body.kind,'skin-body');
assert.equal(hair.kind,'hair');
assert.equal(hair.alphaHash,true);
assert.ok(head.roughness<body.roughness);

const beat={gaze:[.04,.02],asymmetry:.07,smile:.28,surprise:0,sad:0,anger:0,blink:.15,mouth:.55};
const a=faceWeights(beat,'speak',1.17,3),b=faceWeights(beat,'speak',1.31,3);
for(const weights of [a,b])for(const [name,value] of Object.entries(weights))assert.ok(Number.isFinite(value)&&value>=0&&value<=1,`${name}=${value}`);
assert.notEqual(a.jawOpen,b.jawOpen);
assert.ok(a.mouthUpperUpLeft>0&&a.mouthLowerDownRight>0);
assert.notEqual(a.eyeBlinkLeft,a.eyeBlinkRight);

const source=await readFile(new URL('../video-editor-src/motion-assets-entry.js',import.meta.url),'utf8');
assert.match(source,/applySkinMicrodetail/);
assert.match(source,/studioPore/);
assert.match(source,/alphaHash=true/);
assert.match(source,/window\.StudioAsset3D=\{version:15,/);
console.log('PASS realistic humans: material-aware skin\/hair and multi-channel facial motion.');
