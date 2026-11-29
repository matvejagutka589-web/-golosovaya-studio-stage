/**
 * Public entrypoint for the standalone `automatic-cinematic-director` module
 * for Project «Голосовая».
 */

export {
  CatalogRegistry,
  SUPPORTED_MANIFEST_KINDS,
  validateManifest,
  createDefaultRegistry,
} from './catalog-registry.mjs';

export { SemanticAnalyzer, normalizeRu } from './semantic-analyzer.mjs';
export { ResourceMatcher } from './resource-matcher.mjs';
export { ContinuityEngine } from './continuity-engine.mjs';
export {
  VoiceSyncPlanner,
  LIGHTING_PRESETS,
  parseSrt,
  formatSrtTime,
  buildCameraSpec,
  buildLighting,
} from './voice-sync.mjs';
export { SemanticEvaluator } from './semantic-evaluator.mjs';
export { AutomaticCinematicDirector } from './storyboard-compiler.mjs';

import { createDefaultRegistry } from './catalog-registry.mjs';
import { AutomaticCinematicDirector } from './storyboard-compiler.mjs';

/**
 * Convenience factory that loads default JSON manifests (and any external manifests)
 * and returns a ready-to-use AutomaticCinematicDirector instance.
 */
export async function createDirector({
  baseUrl = null,
  externalManifests = [],
  plugins = [],
  fetcher = globalThis.fetch,
} = {}) {
  const registry = await createDefaultRegistry({ baseUrl, externalManifests, fetcher });
  return new AutomaticCinematicDirector({ registry, plugins });
}
