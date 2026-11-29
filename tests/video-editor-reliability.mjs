import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const ui=await readFile(new URL('../web/video-editor/motion-lab-ui.js',import.meta.url),'utf8');
assert.match(ui,/assetDeadline\(import\('\.\/motion-assets\.bundle\.js(?:\?v=[\w.-]+)?'\).*120000/);
assert.match(ui,/deviceMemory[\s\S]*?120:240/);
assert.match(ui,/Реалистичный 3D не загрузился вовремя\. Включён стабильный 3D/);
assert.match(ui,/const fallback=selectedStyle\(\)==='3d'\?'editorial':'3d'/);
assert.doesNotMatch(ui,/const fallback=selectedStyle\(\)==='realistic3d'\?'editorial'/);
console.log('PASS video editor: bounded asset loading and 3D-first recovery.');
