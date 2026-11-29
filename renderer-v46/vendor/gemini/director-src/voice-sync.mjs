/**
 * VoiceSyncPlanner — synchronizes storyboard scenes with voiceover timestamps
 * (SRT, word-level timing, or Russian narration tempo) and computes automatic
 * camera shot selection, framing (9:16 or 16:9), lighting, and montage transitions.
 */

function round2(n) {
  return Math.round(n * 100) / 100;
}

function parseTimestamp(ts) {
  const m = String(ts || '').trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!m) return 0;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const ms = Number(m[4].padEnd(3, '0'));
  return round2(h * 3600 + min * 60 + sec + ms / 1000);
}

export function formatSrtTime(seconds) {
  const clamped = Math.max(0, Number(seconds) || 0);
  const totalMs = Math.round(clamped * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor(totalMs / 60000) % 60;
  const s = Math.floor(totalMs / 1000) % 60;
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Parses standard SRT subtitles into timed cue segments (seconds).
 */
export function parseSrt(srtText) {
  const blocks = String(srtText || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim());
    const startSec = parseTimestamp(startRaw);
    const endSec = Math.max(startSec + 0.25, parseTimestamp(endRaw));
    const text = lines.slice(timeIdx + 1).join(' ').trim();
    cues.push({
      index: cues.length,
      startSec,
      endSec,
      durationSec: round2(endSec - startSec),
      text,
    });
  }
  return cues;
}

export const LIGHTING_PRESETS = Object.freeze({
  dawn: {
    keyColor: '#f5b889',
    keyIntensity: 2.0,
    fillColor: '#6f8fb8',
    fillIntensity: 0.72,
    rimColor: '#ffd4a3',
    rimIntensity: 0.95,
    skyColor: '#4a556e',
    groundColor: '#25262e',
    fogColor: '#3b4254',
    fogNear: 7.5,
    fogFar: 26,
    exposure: 1.04,
    mood: 'Рассветное косое солнце и прохладные тени',
  },
  morning: {
    keyColor: '#fff1d9',
    keyIntensity: 2.35,
    fillColor: '#98b4d4',
    fillIntensity: 0.85,
    rimColor: '#ffe4b8',
    rimIntensity: 0.75,
    skyColor: '#7b99b8',
    groundColor: '#3d3a35',
    fogColor: '#6f859c',
    fogNear: 9,
    fogFar: 32,
    exposure: 1.1,
    mood: 'Чистый утренний дневной свет',
  },
  noon: {
    keyColor: '#fff7ea',
    keyIntensity: 2.55,
    fillColor: '#9cb8d6',
    fillIntensity: 0.9,
    rimColor: '#ffffff',
    rimIntensity: 0.65,
    skyColor: '#8aa9c9',
    groundColor: '#48453e',
    fogColor: '#7e97b0',
    fogNear: 10,
    fogFar: 36,
    exposure: 1.12,
    mood: 'Высокий дневной контрастный свет',
  },
  golden_hour: {
    keyColor: '#ffaa63',
    keyIntensity: 2.35,
    fillColor: '#62799e',
    fillIntensity: 0.7,
    rimColor: '#ffca85',
    rimIntensity: 1.15,
    skyColor: '#5c4b59',
    groundColor: '#2c2524',
    fogColor: '#52444d',
    fogNear: 7.5,
    fogFar: 28,
    exposure: 1.06,
    mood: 'Тёплый закатный золотой час',
  },
  dusk: {
    keyColor: '#e8b382',
    keyIntensity: 1.85,
    fillColor: '#5b7aa8',
    fillIntensity: 0.76,
    rimColor: '#9cbde6',
    rimIntensity: 0.95,
    skyColor: '#2a3447',
    groundColor: '#1b1d24',
    fogColor: '#232b3b',
    fogNear: 7,
    fogFar: 25,
    exposure: 1.02,
    mood: 'Вечерний контраст тёплых ламп и синих сумерек',
  },
  night: {
    keyColor: '#88aee0',
    keyIntensity: 1.45,
    fillColor: '#394f73',
    fillIntensity: 0.58,
    rimColor: '#f2b879',
    rimIntensity: 1.15,
    skyColor: '#101726',
    groundColor: '#0e1118',
    fogColor: '#121926',
    fogNear: 6,
    fogFar: 22,
    exposure: 0.96,
    mood: 'Ночной лунный свет и тёплый практический фонарь',
  },
});

export function buildLighting(timeOfDay, eraId, weather, emotionId, envCategory) {
  const base = LIGHTING_PRESETS[timeOfDay] || LIGHTING_PRESETS.dusk;
  const lighting = { ...base, timeOfDay, weather, eraGrade: eraId };

  // Subtle historical era color grade
  if (eraId === 'imperial_19c' || eraId === 'ancient') {
    lighting.keyColor = timeOfDay === 'night' ? '#e8a962' : '#f2c185';
    lighting.fogColor = timeOfDay === 'night' ? '#1c1816' : '#40362e';
    lighting.mood = `${base.mood} · тёплый исторический тон`;
  } else if (eraId === 'early_20c' || eraId === 'soviet_mid20c') {
    lighting.fillColor = '#6b7b87';
    lighting.exposure = round2(base.exposure * 0.97);
    lighting.mood = `${base.mood} · киноплёнка XX века`;
  }

  if (weather === 'rain' || weather === 'fog') {
    lighting.fogNear = Math.max(4.5, base.fogNear - 2.2);
    lighting.fogFar = Math.max(15, base.fogFar - 7);
    lighting.keyIntensity = round2(lighting.keyIntensity * 0.88);
  } else if (weather === 'snow') {
    lighting.fillColor = '#a9c1db';
    lighting.fillIntensity = round2(base.fillIntensity + 0.15);
  }

  if (emotionId === 'emo_shock_disbelief' || emotionId === 'emo_angry_conflict') {
    lighting.rimIntensity = round2(lighting.rimIntensity + 0.25);
  }

  if (envCategory === 'indoor') {
    lighting.fogNear = Math.max(8, lighting.fogNear + 2);
    lighting.fogFar = Math.max(24, lighting.fogFar + 4);
  }

  return lighting;
}

export function buildCameraSpec(scene, sceneIndex, totalScenes, aspectRatio = '9:16', forcedShotType = null) {
  const isVertical = aspectRatio === '9:16';
  const actors = scene.actors || [];
  const primary = actors[0] || { positionMeters: [0, 0, 0.8], heightMeters: 1.74, seated: false };
  const secondary = actors[1] || null;
  const primaryEmotion = primary.performance?.emotionId || 'emo_calm_focused';
  const primaryAction = primary.performance?.baseActionId || 'act_idle_stand';

  // Automatic shot selection honoring cinematic grammar and scene intent
  let shotType = forcedShotType;
  if (!shotType) {
    if (scene.recommendedShots && scene.recommendedShots.length > 0) {
      shotType = scene.recommendedShots[sceneIndex % scene.recommendedShots.length];
    } else if (sceneIndex === 0) {
      shotType = actors.length >= 2 ? 'TWO_SHOT' : 'WS';
    } else if (scene.locationChanged) {
      shotType = 'WS';
    } else if (primaryEmotion === 'emo_shock_disbelief' || primaryAction === 'act_react_shock') {
      shotType = 'CU';
    } else if (scene.interactionId === 'int_solo_inspect_discovery' && scene.props?.length > 0 && sceneIndex > 0) {
      shotType = 'INSERT';
    } else if (scene.isDialogue && actors.length >= 2) {
      shotType = sceneIndex % 3 === 0 ? 'TWO_SHOT' : 'OTS';
    } else if (primaryEmotion === 'emo_angry_conflict') {
      shotType = 'LOW_ANGLE';
    } else if (sceneIndex === totalScenes - 1) {
      shotType = actors.length >= 2 ? 'TWO_SHOT' : 'MCU';
    } else {
      const cycle = ['MS', 'MCU', 'TWO_SHOT', 'CU'];
      shotType = actors.length >= 2 ? cycle[sceneIndex % cycle.length] : (sceneIndex % 2 === 0 ? 'MS' : 'MCU');
    }
  }

  const eyeY = primary.seated ? 1.18 : Math.max(1.22, (primary.heightMeters || 1.74) - 0.16);
  const chestY = primary.seated ? 0.96 : eyeY - 0.28;
  const midX = secondary
    ? (primary.positionMeters[0] + secondary.positionMeters[0]) * 0.5
    : primary.positionMeters[0];
  const midZ = secondary
    ? (primary.positionMeters[2] + secondary.positionMeters[2]) * 0.5
    : primary.positionMeters[2];

  // Camera strictly remains on positive-Z side (180-degree axis)
  const distScale = isVertical ? 1.18 : 1.0;
  let pos = [midX, chestY + 0.12, midZ + 3.6 * distScale];
  let target = [midX, chestY, midZ];
  let fovDeg = isVertical ? 44 : 38;
  let movement = 'slow_push';

  switch (shotType) {
    case 'WS':
      pos = [midX + 0.25, 1.55, midZ + 4.8 * distScale];
      target = [midX, 1.05, midZ - 0.2];
      fovDeg = isVertical ? 48 : 42;
      movement = 'pan_reveal';
      break;
    case 'TWO_SHOT':
      pos = [midX, 1.32, midZ + 3.45 * distScale];
      target = [midX, 1.18, midZ];
      fovDeg = isVertical ? 45 : 38;
      movement = 'slow_push';
      break;
    case 'OTS': {
      // Over-the-shoulder of secondary looking at primary (respects positive-Z 180° rule)
      const speaker = primary;
      const listener = secondary || primary;
      const sideSign = speaker.positionMeters[0] <= listener.positionMeters[0] ? 1 : -1;
      pos = [listener.positionMeters[0] + sideSign * 0.55, eyeY - 0.04, listener.positionMeters[2] + 1.65 * distScale];
      target = [speaker.positionMeters[0], eyeY - 0.08, speaker.positionMeters[2]];
      fovDeg = isVertical ? 40 : 35;
      movement = 'static';
      break;
    }
    case 'MS':
      pos = [primary.positionMeters[0] + 0.22, chestY + 0.14, primary.positionMeters[2] + 2.65 * distScale];
      target = [primary.positionMeters[0], chestY + 0.05, primary.positionMeters[2]];
      fovDeg = isVertical ? 42 : 36;
      movement = primaryAction === 'act_walk_steady' || primaryAction === 'act_run_urgent' ? 'dolly_track' : 'slow_push';
      break;
    case 'MCU':
      pos = [primary.positionMeters[0] + 0.14, eyeY - 0.02, primary.positionMeters[2] + 1.72 * distScale];
      target = [primary.positionMeters[0], eyeY - 0.08, primary.positionMeters[2]];
      fovDeg = isVertical ? 38 : 34;
      movement = 'slow_push';
      break;
    case 'CU':
      pos = [primary.positionMeters[0] + 0.08, eyeY, primary.positionMeters[2] + 1.12 * distScale];
      target = [primary.positionMeters[0], eyeY - 0.03, primary.positionMeters[2]];
      fovDeg = isVertical ? 34 : 30;
      movement = primaryEmotion === 'emo_shock_disbelief' || primaryEmotion === 'emo_anxious_tense'
        ? 'handheld_subtle'
        : 'slow_push';
      break;
    case 'INSERT': {
      const prop = scene.props?.[0];
      const pPos = prop ? prop.positionMeters : [primary.positionMeters[0], chestY, primary.positionMeters[2] + 0.25];
      pos = [pPos[0] + 0.35, pPos[1] + 0.28, pPos[2] + 0.92 * distScale];
      target = [pPos[0], pPos[1], pPos[2]];
      fovDeg = isVertical ? 36 : 32;
      movement = 'slow_push';
      break;
    }
    case 'LOW_ANGLE':
      pos = [primary.positionMeters[0] - 0.25, 0.82, primary.positionMeters[2] + 2.15 * distScale];
      target = [primary.positionMeters[0], eyeY - 0.02, primary.positionMeters[2]];
      fovDeg = isVertical ? 42 : 38;
      movement = 'handheld_subtle';
      break;
    case 'HIGH_ANGLE':
      pos = [midX + 0.4, 2.55, midZ + 3.4 * distScale];
      target = [midX, 0.95, midZ];
      fovDeg = isVertical ? 44 : 40;
      movement = 'pan_reveal';
      break;
    default:
      break;
  }

  return {
    shotType,
    aspectRatio,
    fovDeg,
    positionMeters: pos.map(round2),
    targetMeters: target.map(round2),
    movement,
    transitionIn: sceneIndex === 0 ? 'fade_in' : scene.locationChanged || scene.timeChanged ? 'dissolve' : scene.isDialogue ? 'j_cut' : 'cut',
  };
}

export class VoiceSyncPlanner {
  /**
   * Computes exact scene time intervals (seconds), voiceover sync cues,
   * camera cinematography, and lighting for every staged scene.
   */
  plan(stagedScenes, analysis, options = {}) {
    const aspectRatio = options.aspectRatio === '16:9' ? '16:9' : '9:16';
    const preset = options.preset || (aspectRatio === '9:16' ? 'tiktok_vertical' : 'widescreen_cinema');
    const speechRateWps = Number(options.speechRateWps) || 2.45;

    // Resolve voice cues if SRT or explicit voiceSegments were provided
    let voiceCues = [];
    let syncMode = 'estimated_narration_ru';

    if (options.srt && String(options.srt).trim()) {
      voiceCues = parseSrt(options.srt);
      if (voiceCues.length > 0) syncMode = 'srt_voiceover';
    } else if (Array.isArray(options.voiceSegments) && options.voiceSegments.length > 0) {
      voiceCues = options.voiceSegments.map((seg, idx) => ({
        index: idx,
        startSec: round2(Number(seg.startSec) || 0),
        endSec: round2(Math.max((Number(seg.startSec) || 0) + 0.5, Number(seg.endSec) || 3)),
        durationSec: round2(Math.max(0.5, (Number(seg.endSec) || 3) - (Number(seg.startSec) || 0))),
        text: String(seg.text || ''),
      }));
      syncMode = 'external_voice_segments';
    }

    const rawDurations = stagedScenes.map((scene) => {
      const words = Math.max(4, scene.wordCount || 8);
      const baseSpeech = words / speechRateWps;
      const pauseWeight = scene.locationChanged ? 0.85 : scene.isDialogue ? 0.45 : 0.6;
      const shockBoost = scene.performances?.[0]?.emotionId === 'emo_shock_disbelief' ? 0.55 : 0;
      return Math.max(2.6, Math.min(11.5, baseSpeech + pauseWeight + shockBoost));
    });

    // Align durations to voiceover cues or optional target duration (e.g. TikTok 30-60s)
    let sceneTimings = [];
    if (voiceCues.length > 0) {
      const totalVoiceDur = voiceCues[voiceCues.length - 1].endSec;
      const perScene = voiceCues.length / stagedScenes.length;
      let cursor = 0;
      for (let i = 0; i < stagedScenes.length; i++) {
        const cueStartIdx = Math.min(voiceCues.length - 1, Math.floor(i * perScene));
        const cueEndIdx = i === stagedScenes.length - 1
          ? voiceCues.length - 1
          : Math.max(cueStartIdx, Math.min(voiceCues.length - 1, Math.floor((i + 1) * perScene) - 1));
        const startSec = i === 0 ? voiceCues[0].startSec : cursor;
        const endSec = i === stagedScenes.length - 1
          ? totalVoiceDur
          : Math.max(startSec + 1.2, voiceCues[cueEndIdx].endSec);
        cursor = round2(endSec);
        sceneTimings.push({
          startSec: round2(startSec),
          endSec: round2(endSec),
          durationSec: round2(endSec - startSec),
          cueIndices: [cueStartIdx, cueEndIdx],
        });
      }
    } else {
      let total = rawDurations.reduce((a, b) => a + b, 0);
      let scale = 1;
      if (options.targetDurationSec && Number(options.targetDurationSec) >= 10) {
        scale = Number(options.targetDurationSec) / total;
      } else if (preset === 'tiktok_vertical' && options.clampTikTokDuration !== false) {
        if (total < 30 && stagedScenes.length >= 4) {
          scale = 34 / total;
        } else if (total > 60) {
          scale = 56 / total;
        }
      }

      let cursor = 0;
      for (let i = 0; i < stagedScenes.length; i++) {
        const dur = round2(Math.max(2.2, rawDurations[i] * scale));
        const startSec = round2(cursor);
        const endSec = round2(cursor + dur);
        cursor = endSec;
        sceneTimings.push({
          startSec,
          endSec,
          durationSec: dur,
          cueIndices: [i, i],
        });
      }
    }

    // Build final scenes with camera, lighting, subtitles & voice sync metadata
    const scenes = stagedScenes.map((scene, idx) => {
      const timing = sceneTimings[idx];
      const primaryEmotion = scene.performances?.[0]?.emotionId || 'emo_calm_focused';
      const lighting = buildLighting(
        scene.timeOfDay,
        analysis.era.id,
        scene.weather,
        primaryEmotion,
        scene.environmentCategory
      );
      const camera = buildCameraSpec(scene, idx, stagedScenes.length, aspectRatio, scene.manualShotType || null);

      return {
        sceneId: `scene_${String(idx + 1).padStart(2, '0')}`,
        index: idx,
        beatId: scene.beatId,
        text: scene.text,
        subtitleText: scene.text,
        startSec: timing.startSec,
        endSec: timing.endSec,
        durationSec: timing.durationSec,
        isDialogue: scene.isDialogue,
        speakerId: scene.speakerId,
        environmentId: scene.environmentId,
        environmentLabel: scene.environmentLabel,
        environmentCategory: scene.environmentCategory,
        timeOfDay: scene.timeOfDay,
        timeOfDayLabel: scene.timeOfDayLabel,
        weather: scene.weather,
        interactionId: scene.interactionId,
        interactionLabel: scene.interactionLabel,
        actors: scene.actors,
        props: scene.props,
        camera,
        lighting,
        axis180Side: scene.axis180Side,
        dependencies: scene.dependencies,
        transitionReason: scene.transitionReason,
        limitations: scene.limitations,
        voiceCueIndices: timing.cueIndices,
      };
    });

    const totalDurationSec = scenes.length > 0 ? round2(scenes[scenes.length - 1].endSec) : 0;
    const generatedCues = voiceCues.length > 0
      ? voiceCues
      : scenes.map((sc, i) => ({
          index: i,
          startSec: sc.startSec,
          endSec: sc.endSec,
          durationSec: sc.durationSec,
          text: sc.subtitleText,
        }));

    return {
      scenes,
      totalDurationSec,
      voiceTrack: {
        syncMode,
        speechRateWps,
        totalDurationSec,
        cueCount: generatedCues.length,
        cues: generatedCues,
      },
    };
  }
}
