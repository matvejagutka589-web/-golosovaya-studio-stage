import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function validateFormat(asset, bytes) {
  if (asset.type === 'glb') {
    if (bytes.subarray(0, 4).toString('ascii') !== 'glTF') throw new Error(`${asset.id}: invalid GLB magic`);
    if (bytes.readUInt32LE(4) !== 2) throw new Error(`${asset.id}: unsupported GLB version`);
    if (bytes.readUInt32LE(8) !== bytes.length) throw new Error(`${asset.id}: GLB declared length mismatch`);
  } else if (asset.type === 'hdr') {
    const header = bytes.subarray(0, Math.min(bytes.length, 2048)).toString('ascii');
    if (!header.startsWith('#?RADIANCE') || !header.includes('FORMAT=32-bit_rle_rgbe')) throw new Error(`${asset.id}: invalid Radiance HDR header`);
    if (!/-Y\s+\d+\s+\+X\s+\d+/.test(header)) throw new Error(`${asset.id}: missing HDR resolution`);
  } else if (asset.type === 'jpeg') {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new Error(`${asset.id}: invalid JPEG markers`);
  } else if (asset.type === 'javascript') {
    const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (!source.includes('export{') || !source.includes('initEnvironmentShowcase')) throw new Error(`${asset.id}: incomplete JavaScript module`);
  } else {
    throw new Error(`${asset.id}: unsupported asset type ${asset.type}`);
  }
}

export async function assembleLargeAssets({ manifestPath = 'large-assets/manifest.json', outputRoot = 'dist/client', verifyOnly = false } = {}) {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const results = [];
  for (const asset of manifest.assets) {
    const chunks = [];
    for (const part of asset.parts) {
      const bytes = await readFile(resolve(part.path));
      if (bytes.length !== part.size) throw new Error(`${asset.id}: ${part.path} size ${bytes.length} != ${part.size}`);
      chunks.push(bytes);
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.length !== asset.size) throw new Error(`${asset.id}: assembled size ${bytes.length} != ${asset.size}`);
    const actualHash = sha256(bytes);
    if (asset.sha256 && actualHash !== asset.sha256) throw new Error(`${asset.id}: SHA-256 ${actualHash} != ${asset.sha256}`);
    validateFormat(asset, bytes);
    if (!verifyOnly) {
      const destination = resolve(outputRoot, asset.target);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, bytes);
    }
    results.push({ id: asset.id, target: asset.target, size: bytes.length, sha256: actualHash, status: 'PASS' });
  }
  return results;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const verifyOnly = process.argv.includes('--verify-only');
  const results = await assembleLargeAssets({ verifyOnly });
  console.log(JSON.stringify({ status: 'PASS', verifyOnly, assets: results }, null, 2));
}

