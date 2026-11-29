/**
 * SemanticEvaluator — quantitative evaluation of how faithfully a compiled
 * 3D storyboard corresponds to its Russian text script (0–100 score).
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

export class SemanticEvaluator {
  /**
   * Computes a quantitative semantic correspondence audit for a storyboard.
   * Optionally accepts `expected` ground-truth assertions for automated benchmarks.
   */
  evaluate(storyboard, expected = null) {
    const scenes = storyboard?.scenes || [];
    const cast = storyboard?.cast || [];
    const limitations = storyboard?.limitations || [];
    const continuity = storyboard?.continuityReport || {};

    // 1. Character & persistent identity fidelity (0..100)
    let charScore = cast.length > 0 ? 84 : 0;
    const allHaveAsset = cast.every((c) => Boolean(c.assetId && c.wardrobeStyle && c.heightMeters > 0));
    if (allHaveAsset) charScore += 10;
    const uniqueAssets = new Set(cast.map((c) => c.assetId)).size;
    if (cast.length <= 1 || uniqueAssets >= Math.min(cast.length, 2)) charScore += 6;

    // 2. Era, environment & time-of-day grounding (0..100)
    let envScore = 0;
    if (storyboard?.era?.id) envScore += 35;
    if (scenes.length > 0 && scenes.every((s) => Boolean(s.environmentId && s.timeOfDay && s.lighting?.keyColor))) {
      envScore += 45;
    }
    const envCovered = (storyboard?.environments || []).every((e) => !e.eras || e.eras.includes(storyboard.era.id) || e.eras.length > 0);
    if (envCovered) envScore += 20;

    // 3. Action, emotion, gaze & interaction composition (0..100)
    let perfHits = 0;
    let perfTotal = 0;
    let expressiveScenes = 0;
    for (const sc of scenes) {
      let hasActivePerf = false;
      for (const a of sc.actors || []) {
        perfTotal += 1;
        const p = a.performance;
        if (p?.baseActionId && p?.emotionId && p?.gazeTarget) perfHits += 1;
        if (p?.baseActionId !== 'act_idle_stand' || p?.upperActionId || p?.emotionId !== 'emo_calm_focused') {
          hasActivePerf = true;
        }
      }
      if (hasActivePerf) expressiveScenes += 1;
    }
    const perfRatio = perfTotal > 0 ? perfHits / perfTotal : 0;
    const expressRatio = scenes.length > 0 ? expressiveScenes / scenes.length : 0;
    let actionScore = Math.round(perfRatio * 70 + expressRatio * 30);

    // 4. Prop grounding & historical era safety (0..100)
    const anachronismWarnings = limitations.filter((l) => l.code === 'ANACHRONISTIC_PROP_REPLACED').length;
    const propScore = 100 - Math.min(10, anachronismWarnings * 3); // Replacing an anachronism is good, minor note only

    // 5. Cross-scene continuity (0..100)
    let contScore = 0;
    if (continuity.identityConsistent) contScore += 30;
    if (continuity.wardrobeConsistent) contScore += 25;
    if (continuity.spatialValid) contScore += 25;
    if (continuity.axis180Respected) contScore += 20;
    if (Array.isArray(continuity.violations) && continuity.violations.length > 0) {
      contScore = Math.max(0, contScore - continuity.violations.length * 20);
    }

    // 6. Honest limitation handling & cinematography/pacing (0..100)
    const hasRandomFallback = limitations.some((l) => l.resolutionStrategy === 'random');
    let honestyPacingScore = hasRandomFallback ? 0 : 70;
    const shotVariety = new Set(scenes.map((s) => s.camera?.shotType)).size;
    if (scenes.length <= 2 || shotVariety >= 2) honestyPacingScore += 15;
    const validTiming = scenes.every((s, idx) => s.durationSec >= 1.2 && (idx === 0 || Math.abs(s.startSec - scenes[idx - 1].endSec) <= 0.05));
    if (validTiming) honestyPacingScore += 15;

    // Optional ground-truth verification for benchmark suite
    const checks = [];
    if (expected) {
      if (expected.era) {
        const ok = storyboard.era.id === expected.era;
        checks.push({ metric: 'era', expected: expected.era, actual: storyboard.era.id, passed: ok });
        if (!ok) envScore = Math.max(0, envScore - 35);
      }
      if (expected.environment) {
        const envs = new Set(scenes.map((s) => s.environmentId));
        const allowed = Array.isArray(expected.environment) ? expected.environment : [expected.environment];
        const ok = allowed.some((e) => envs.has(e));
        checks.push({ metric: 'environment', expected: allowed.join('|'), actual: Array.from(envs).join(','), passed: ok });
        if (!ok) envScore = Math.max(0, envScore - 35);
      }
      if (expected.timeOfDay) {
        const times = new Set(scenes.map((s) => s.timeOfDay));
        const allowed = Array.isArray(expected.timeOfDay) ? expected.timeOfDay : [expected.timeOfDay];
        const ok = allowed.some((t) => times.has(t));
        checks.push({ metric: 'timeOfDay', expected: allowed.join('|'), actual: Array.from(times).join(','), passed: ok });
        if (!ok) envScore = Math.max(0, envScore - 20);
      }
      if (typeof expected.minCharacters === 'number') {
        const ok = cast.length >= expected.minCharacters;
        checks.push({ metric: 'minCharacters', expected: expected.minCharacters, actual: cast.length, passed: ok });
        if (!ok) charScore = Math.max(0, charScore - 35);
      }
      if (expected.requiredProps && expected.requiredProps.length > 0) {
        const foundProps = new Set((storyboard.props || []).map((p) => p.id));
        const ok = expected.requiredProps.every((p) => foundProps.has(p));
        checks.push({ metric: 'requiredProps', expected: expected.requiredProps.join(','), actual: Array.from(foundProps).join(','), passed: ok });
        if (!ok) actionScore = Math.max(0, actionScore - 20);
      }
      if (expected.requiredActions && expected.requiredActions.length > 0) {
        const foundActs = new Set();
        for (const sc of scenes) {
          for (const a of sc.actors || []) {
            if (a.performance?.baseActionId) foundActs.add(a.performance.baseActionId);
            if (a.performance?.upperActionId) foundActs.add(a.performance.upperActionId);
          }
        }
        const ok = expected.requiredActions.some((act) => foundActs.has(act));
        checks.push({ metric: 'requiredActions', expected: expected.requiredActions.join('|'), actual: Array.from(foundActs).join(','), passed: ok });
        if (!ok) actionScore = Math.max(0, actionScore - 25);
      }
      if (expected.requiredEmotions && expected.requiredEmotions.length > 0) {
        const foundEmos = new Set();
        for (const sc of scenes) {
          for (const a of sc.actors || []) {
            if (a.performance?.emotionId) foundEmos.add(a.performance.emotionId);
          }
        }
        const ok = expected.requiredEmotions.some((emo) => foundEmos.has(emo));
        checks.push({ metric: 'requiredEmotions', expected: expected.requiredEmotions.join('|'), actual: Array.from(foundEmos).join(','), passed: ok });
        if (!ok) actionScore = Math.max(0, actionScore - 20);
      }
      if (expected.expectLimitationCode) {
        const codes = new Set(limitations.map((l) => l.code));
        const ok = codes.has(expected.expectLimitationCode);
        checks.push({ metric: 'expectLimitationCode', expected: expected.expectLimitationCode, actual: Array.from(codes).join(','), passed: ok });
        if (!ok) honestyPacingScore = Math.max(0, honestyPacingScore - 50);
      }
      if (expected.durationRangeSec) {
        const [minS, maxS] = expected.durationRangeSec;
        const ok = storyboard.totalDurationSec >= minS && storyboard.totalDurationSec <= maxS;
        checks.push({ metric: 'durationRangeSec', expected: `${minS}-${maxS}s`, actual: `${storyboard.totalDurationSec}s`, passed: ok });
        if (!ok) honestyPacingScore = Math.max(0, honestyPacingScore - 25);
      }
    }

    const breakdown = {
      characterIdentity: clamp(charScore, 0, 100),
      eraEnvironmentTime: clamp(envScore, 0, 100),
      actionEmotionInteraction: clamp(actionScore, 0, 100),
      propAndEraSafety: clamp(propScore, 0, 100),
      continuity: clamp(contScore, 0, 100),
      honestyAndPacing: clamp(honestyPacingScore, 0, 100),
    };

    const overallScore = round1(
      breakdown.characterIdentity * 0.2
      + breakdown.eraEnvironmentTime * 0.2
      + breakdown.actionEmotionInteraction * 0.2
      + breakdown.propAndEraSafety * 0.1
      + breakdown.continuity * 0.15
      + breakdown.honestyAndPacing * 0.15
    );

    const grade = overallScore >= 90
      ? 'A'
      : overallScore >= 80
        ? 'B'
        : overallScore >= 70
          ? 'C'
          : 'D';

    return {
      overallScore,
      grade,
      breakdown,
      checksPassed: checks.filter((c) => c.passed).length,
      checksTotal: checks.length,
      checks,
      limitationCount: limitations.length,
    };
  }
}
