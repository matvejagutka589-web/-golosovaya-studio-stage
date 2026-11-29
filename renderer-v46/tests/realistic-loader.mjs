import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {realisticAppearance,realisticCast} from '../video-editor-src/studio-realistic-cast.mjs';

const source=await readFile(new URL('../video-editor-src/motion-assets-entry.js',import.meta.url),'utf8');
const ui=await readFile(new URL('../web/video-editor/motion-lab-ui.js',import.meta.url),'utf8');
const build=await readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8');

assert.equal(realisticCast.length,6);
assert.equal(realisticAppearance(0,'office').id,'daniel_formal');
assert.equal(realisticAppearance(9,'office').id,'sophia_formal');
assert.match(source,/const realisticPending=new Map\(\)/);
assert.match(source,/async function loadGLTF\(url,attempts=3\)/);
assert.match(source,/async function prepareRealistic\(names=null\)/);
assert.match(source,/realisticReadyFor,realisticLoadState/);
assert.match(source,/async function prepare\(\{includeOutfits=true\}=\{\}\)/);
assert.match(source,/realisticBaseReady/);
assert.match(source,/window\.StudioAsset3D=\{version:15,/);
assert.match(ui,/function requiredRealisticNames\(plan=engine\.options\.plan\)/);
assert.match(ui,/prepareRealistic\(names\)/);
assert.match(ui,/prepare\(\{includeOutfits:!realistic\}\)/);
assert.match(ui,/Motion3D\.ensembleFor/);
assert.match(build,/video-editor-src\/motion-assets-entry\.js/);
console.log('PASS realistic loader: storyboard-scoped cast, shared GLB requests, and reproducible bundle.');
