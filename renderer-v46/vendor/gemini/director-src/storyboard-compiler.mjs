/**
 * AutomaticCinematicDirector — main orchestrator compiling Russian text scripts
 * into machine-readable 3D storyboards ready for Three.js 0.180.0 playback,
 * interactive editing, voiceover sync, and evaluation.
 */

import { SemanticAnalyzer } from './semantic-analyzer.mjs';
import { ResourceMatcher } from './resource-matcher.mjs';
import { ContinuityEngine } from './continuity-engine.mjs';
import { VoiceSyncPlanner, buildCameraSpec, buildLighting, formatSrtTime } from './voice-sync.mjs';
import { SemanticEvaluator } from './semantic-evaluator.mjs';

function round2(n) {
  return Math.round(n * 100) / 100;
}

export class AutomaticCinematicDirector {
  constructor({ registry, analyzer = null, plugins = [] } = {}) {
    if (!registry) {
      throw new Error('AutomaticCinematicDirector requires a CatalogRegistry instance');
    }
    this.registry = registry;
    this.analyzer = analyzer || new SemanticAnalyzer({ plugins });
    this.matcher = new ResourceMatcher(registry);
    this.continuity = new ContinuityEngine();
    this.voicePlanner = new VoiceSyncPlanner();
    this.evaluator = new SemanticEvaluator();
  }

  registerAnalyzerPlugin(plugin) {
    this.analyzer.registerPlugin(plugin);
    return this;
  }

  registerExternalManifest(manifest, meta) {
    this.registry.registerManifest(manifest, meta);
    return this;
  }

  /**
   * Synchronous compilation pipeline (zero paid LLM API required).
   */
  compile(scriptText, options = {}) {
    const analysis = this.analyzer.analyze(scriptText, options);
    return this._finalizeFromAnalysis(analysis, options);
  }

  /**
   * Async compilation pipeline supporting async semantic analyzer plugins.
   */
  async compileAsync(scriptText, options = {}) {
    const analysis = await this.analyzer.analyzeAsync(scriptText, options);
    return this._finalizeFromAnalysis(analysis, options);
  }

  _finalizeFromAnalysis(analysis, options = {}) {
    const matched = this.matcher.matchAll(analysis);
    const { stagedScenes, continuityReport } = this.continuity.apply(analysis, matched);
    const planned = this.voicePlanner.plan(stagedScenes, analysis, options);

    const aspectRatio = options.aspectRatio === '16:9' ? '16:9' : '9:16';
    const title = options.title || this._deriveTitle(analysis.rawScript);

    const storyboard = {
      schemaVersion: '1.0.0',
      engine: {
        name: 'automatic-cinematic-director',
        threeVersion: '0.180.0',
        assetFormat: 'gltf-2.0',
        requiresPaidLlm: false,
      },
      coordinateSystem: {
        units: 'meters',
        upAxis: 'Y',
        timeUnit: 'seconds',
        handedness: 'right-handed',
      },
      metadata: {
        title,
        genre: analysis.genre,
        aspectRatio,
        preset: options.preset || (aspectRatio === '9:16' ? 'tiktok_vertical' : 'widescreen_cinema'),
        language: 'ru',
        wordCount: analysis.wordCount,
        pluginsUsed: analysis.pluginsUsed,
        generatedAt: new Date().toISOString(),
      },
      era: analysis.era,
      totalDurationSec: planned.totalDurationSec,
      cast: matched.castBindings,
      environments: matched.environments.map((e) => ({
        id: e.id,
        label: e.label,
        category: e.category,
        uri: e.uri,
        proceduralBuilder: e.proceduralBuilder,
        boundsMeters: e.boundsMeters,
        spawnAnchors: e.spawnAnchors,
        eras: e.eras,
      })),
      props: matched.props.map((p) => ({
        id: p.id,
        label: p.label,
        uri: p.uri,
        proceduralBuilder: p.proceduralBuilder,
        eras: p.eras,
      })),
      scenes: planned.scenes,
      voiceTrack: planned.voiceTrack,
      continuityReport,
      limitations: matched.limitations,
      catalogSummary: this.registry.summary(),
    };

    storyboard.semanticAudit = this.evaluator.evaluate(storyboard, options.expected || null);
    return storyboard;
  }

  /**
   * Recomputes timeline intervals, camera framing, lighting, continuity checks,
   * and semantic audit after manual edits in the Storyboard Editor.
   */
  recompute(storyboard) {
    const aspectRatio = storyboard.metadata?.aspectRatio || '9:16';
    const eraId = storyboard.era?.id || 'contemporary';
    const castMap = new Map((storyboard.cast || []).map((c) => [c.characterId, c]));
    let cursor = 0;

    const updatedScenes = (storyboard.scenes || []).map((scene, idx, arr) => {
      const dur = round2(Math.max(1.2, Number(scene.durationSec) || 4.0));
      const startSec = round2(cursor);
      const endSec = round2(cursor + dur);
      cursor = endSec;

      const envAsset = this.registry.getById('environments', scene.environmentId);
      const envCategory = envAsset?.category || scene.environmentCategory || 'indoor';
      const envLabel = envAsset?.label || scene.environmentLabel || scene.environmentId;

      // Refresh actor labels & persistent identity locks from cast
      const actors = (scene.actors || []).map((a) => {
        const cast = castMap.get(a.characterId);
        const perf = { ...a.performance };
        const baseAsset = this.registry.getById('motions', perf.baseActionId);
        const upperAsset = perf.upperActionId ? this.registry.getById('motions', perf.upperActionId) : null;
        const emoAsset = this.registry.getById('emotions', perf.emotionId);
        perf.baseActionLabel = baseAsset?.label || perf.baseActionLabel;
        perf.upperActionLabel = upperAsset?.label || null;
        perf.emotionLabel = emoAsset?.label || perf.emotionLabel;
        perf.compositeKey = [perf.baseActionId, perf.upperActionId || 'none', perf.emotionId].join('+');

        return {
          ...a,
          assetId: cast?.assetId || a.assetId,
          wardrobeStyle: cast?.wardrobeStyle || a.wardrobeStyle,
          outfitColors: cast?.outfitColors || a.outfitColors,
          seated: perf.baseActionId === 'act_sit_chair',
          performance: perf,
        };
      });

      const primaryEmotion = actors[0]?.performance?.emotionId || 'emo_calm_focused';
      const lighting = buildLighting(scene.timeOfDay, eraId, scene.weather || 'clear', primaryEmotion, envCategory);
      const camera = buildCameraSpec(
        { ...scene, actors, environmentCategory: envCategory },
        idx,
        arr.length,
        aspectRatio,
        scene.camera?.shotType || null
      );

      return {
        ...scene,
        index: idx,
        sceneId: `scene_${String(idx + 1).padStart(2, '0')}`,
        startSec,
        endSec,
        durationSec: dur,
        environmentLabel: envLabel,
        environmentCategory: envCategory,
        actors,
        camera,
        lighting,
        dependencies: {
          ...scene.dependencies,
          previousBeatIds: idx > 0 ? [arr[idx - 1].beatId] : [],
          characterLocks: actors.map((a) => `${a.characterId}:${a.assetId}:${a.wardrobeStyle}`),
        },
      };
    });

    // Ensure every referenced environment is listed in storyboard.environments
    const envIds = new Set(updatedScenes.map((s) => s.environmentId));
    const environments = Array.from(envIds)
      .map((id) => this.registry.getById('environments', id))
      .filter(Boolean)
      .map((e) => ({
        id: e.id,
        label: e.label,
        category: e.category,
        uri: e.uri,
        proceduralBuilder: e.proceduralBuilder,
        boundsMeters: e.boundsMeters,
        spawnAnchors: e.spawnAnchors,
        eras: e.eras,
      }));

    // Re-check continuity invariants
    const identityMap = new Map();
    const wardrobeMap = new Map();
    const violations = [];
    for (const sc of updatedScenes) {
      for (const a of sc.actors) {
        if (identityMap.has(a.characterId) && identityMap.get(a.characterId) !== a.assetId) {
          violations.push(`Identity drift for ${a.characterId} in ${sc.sceneId}`);
        }
        identityMap.set(a.characterId, a.assetId);
        if (wardrobeMap.has(a.characterId) && wardrobeMap.get(a.characterId) !== a.wardrobeStyle) {
          violations.push(`Wardrobe drift for ${a.characterId} in ${sc.sceneId}`);
        }
        wardrobeMap.set(a.characterId, a.wardrobeStyle);
      }
    }

    const totalDurationSec = updatedScenes.length > 0 ? updatedScenes[updatedScenes.length - 1].endSec : 0;
    const next = {
      ...storyboard,
      totalDurationSec,
      environments: environments.length > 0 ? environments : storyboard.environments,
      scenes: updatedScenes,
      voiceTrack: {
        ...storyboard.voiceTrack,
        totalDurationSec,
        cueCount: updatedScenes.length,
        cues: updatedScenes.map((sc, i) => ({
          index: i,
          startSec: sc.startSec,
          endSec: sc.endSec,
          durationSec: sc.durationSec,
          text: sc.subtitleText || sc.text,
        })),
      },
      continuityReport: {
        ...storyboard.continuityReport,
        passed: violations.length === 0,
        identityConsistent: violations.every((v) => !v.includes('Identity')),
        wardrobeConsistent: violations.every((v) => !v.includes('Wardrobe')),
        violations,
      },
    };

    next.semanticAudit = this.evaluator.evaluate(next);
    return next;
  }

  exportSrt(storyboard) {
    const cues = storyboard?.voiceTrack?.cues || [];
    return cues
      .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.startSec)} --> ${formatSrtTime(cue.endSec)}\n${cue.text}\n`)
      .join('\n');
  }

  _deriveTitle(scriptText) {
    const firstLine = String(scriptText || '').split('\n')[0].trim();
    const cleaned = firstLine.replace(/^[—–-]\s*/, '').replace(/\s+/g, ' ');
    return cleaned.length > 56 ? `${cleaned.slice(0, 53)}…` : cleaned || 'Без названия';
  }
}
