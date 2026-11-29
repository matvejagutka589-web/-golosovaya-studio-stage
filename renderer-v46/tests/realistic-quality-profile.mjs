import assert from 'node:assert/strict';
import {qualityProfile,softwareRenderer} from '../video-editor-src/studio-quality-profile.mjs';

assert.equal(softwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'),true);
assert.equal(softwareRenderer('NVIDIA GeForce RTX 4070'),false);
assert.equal(qualityProfile({renderer:'SwiftShader',width:720,offline:true}).name,'software');
assert.equal(qualityProfile({renderer:'SwiftShader',width:720,offline:true}).renderWidth,216);
assert.equal(qualityProfile({renderer:'SwiftShader',width:720,offline:true}).shadows,false);
assert.equal(qualityProfile({renderer:'NVIDIA',width:720,offline:true}).name,'cinematic');
assert.equal(qualityProfile({renderer:'NVIDIA',width:1080,deviceMemory:4,offline:true}).name,'balanced');
assert.equal(qualityProfile({renderer:'SwiftShader',width:720,offline:false}).name,'cinematic');
assert.equal(qualityProfile({requested:'balanced',renderer:'SwiftShader',width:1080,offline:true}).renderWidth,810);
console.log('realistic quality profiles: PASS');
