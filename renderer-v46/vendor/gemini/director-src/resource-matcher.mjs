/**
 * ResourceMatcher — binds semantic entities to CatalogRegistry assets,
 * composes base + upper actions + emotions + interactions,
 * and enforces honest limitation handling (NEVER substitutes random unrelated animation).
 */

function scoreByTags(asset, tokens) {
  let score = 0;
  const tagSet = new Set((asset.tags || []).map((t) => t.toLowerCase()));
  for (const tok of tokens) {
    if (tagSet.has(tok)) score += 3;
    else {
      for (const tag of tagSet) {
        if (tok.length >= 4 && (tag.includes(tok.slice(0, 4)) || tok.includes(tag.slice(0, 4)))) {
          score += 1;
          break;
        }
      }
    }
  }
  return score;
}

export class ResourceMatcher {
  constructor(registry) {
    if (!registry) throw new Error('ResourceMatcher requires a CatalogRegistry instance');
    this.registry = registry;
  }

  matchAll(analysis) {
    const limitations = [];
    const castBindings = this._bindCharacters(analysis.characters, analysis.era.id);
    const environmentBindings = new Map();
    const propBindings = new Map();
    const matchedBeats = [];

    for (const prop of analysis.props) {
      const resolved = this._bindProp(prop.id, analysis.era.id, limitations, prop.firstBeatIndex);
      if (resolved) propBindings.set(prop.id, resolved);
    }

    for (const beat of analysis.beats) {
      const env = this._bindEnvironment(beat.environmentId, analysis.era.id, limitations, beat.index);
      environmentBindings.set(env.id, env);

      // Resolve props in beat
      const beatPropAssets = [];
      for (const pid of beat.propIds) {
        const resolved = propBindings.get(pid) || this._bindProp(pid, analysis.era.id, limitations, beat.index);
        if (resolved) {
          propBindings.set(pid, resolved);
          beatPropAssets.push(resolved);
        }
      }

      // Resolve interaction recipe if present
      const interactionAsset = beat.interactionId
        ? this.registry.getById('interactions', beat.interactionId)
        : null;

      // Resolve emotion
      const emotionAsset = this.registry.getById('emotions', beat.emotionId)
        || this.registry.getById('emotions', 'emo_calm_focused');

      // Honest handling of unsupported semantic requests in this beat
      const beatLimitations = [];
      let stagingOverride = null;
      for (const req of beat.unsupportedRequests || []) {
        const entry = this._handleUnsupported(req, beat, emotionAsset);
        beatLimitations.push(entry);
        limitations.push(entry);
        if (!stagingOverride) stagingOverride = entry;
      }

      // Compose per-actor performance (baseAction + upperAction + emotion + gaze)
      const performances = beat.characterIds.map((charId, roleIdx) => {
        const isPrimary = roleIdx === 0;
        let baseActionId = beat.baseActionId;
        let upperActionId = isPrimary ? beat.upperActionId : null;
        let gazeTarget = isPrimary ? beat.gazeTarget : `character:${beat.characterIds[0]}`;
        let actorEmotionId = emotionAsset.id;

        if (interactionAsset?.actorRoles) {
          const roleKeys = Object.keys(interactionAsset.actorRoles);
          const roleSpec = interactionAsset.actorRoles[roleKeys[roleIdx]] || interactionAsset.actorRoles[roleKeys[0]];
          if (roleSpec) {
            if (!isPrimary || baseActionId === 'act_idle_stand') {
              baseActionId = roleSpec.baseAction || baseActionId;
            }
            if (!upperActionId && roleSpec.upperAction) {
              upperActionId = roleSpec.upperAction;
            }
            if (roleSpec.gaze === 'partner' && beat.characterIds.length >= 2) {
              const other = beat.characterIds[isPrimary ? 1 : 0];
              gazeTarget = `character:${other}`;
            } else if (roleSpec.gaze === 'prop' && beatPropAssets[0]) {
              gazeTarget = `prop:${beatPropAssets[0].id}`;
            }
          }
        }

        // Apply honest alternative staging when an unsupported stunt/object was requested
        if (stagingOverride) {
          if (stagingOverride.resolutionStrategy === 'offscreen_reaction_closeup') {
            baseActionId = 'act_react_shock';
            upperActionId = null;
            gazeTarget = 'offscreen_up';
          } else if (stagingOverride.resolutionStrategy === 'offscreen_gaze_and_cutaway') {
            baseActionId = 'act_turn_look';
            upperActionId = null;
            gazeTarget = 'offscreen';
          } else if (stagingOverride.resolutionStrategy === 'dramatic_silhouette_reaction') {
            baseActionId = 'act_react_shock';
            upperActionId = null;
            gazeTarget = 'offscreen';
          } else if (stagingOverride.resolutionStrategy === 'explicit_limitation_shore') {
            baseActionId = 'act_idle_stand';
            upperActionId = null;
            gazeTarget = 'offscreen_forward';
          }
        }

        const baseAction = this.registry.getById('motions', baseActionId);
        const upperAction = upperActionId ? this.registry.getById('motions', upperActionId) : null;

        if (!baseAction) {
          const missing = {
            beatIndex: beat.index,
            beatId: beat.id,
            severity: 'explicit_limitation',
            category: 'motion',
            code: 'MISSING_BASE_MOTION',
            requestedConcept: baseActionId,
            resolutionStrategy: 'hold_attentive_idle',
            reason: `Действие "${baseActionId}" отсутствует в каталоге движений.`,
            stagingNote: 'Случайная анимация запрещена; персонаж удерживает нейтральную внимательную позу с сохранением эмоции и взгляда.',
          };
          beatLimitations.push(missing);
          limitations.push(missing);
        }

        return {
          characterId: charId,
          roleInBeat: isPrimary ? 'primary' : 'secondary',
          baseActionId: baseAction ? baseAction.id : 'act_idle_stand',
          baseActionLabel: baseAction ? baseAction.label : 'Спокойно стоит / слушает',
          upperActionId: upperAction ? upperAction.id : null,
          upperActionLabel: upperAction ? upperAction.label : null,
          emotionId: actorEmotionId,
          emotionLabel: emotionAsset.label,
          emotionIntensity: beat.emotionIntensity,
          gazeTarget,
          heldPropId: isPrimary && beatPropAssets[0]?.capabilities?.includes('hand_hold')
            ? beatPropAssets[0].id
            : null,
          compositeKey: [baseAction?.id || 'act_idle_stand', upperAction?.id || 'none', actorEmotionId].join('+'),
          isHonestAlternative: Boolean(stagingOverride),
        };
      });

      matchedBeats.push({
        beatId: beat.id,
        index: beat.index,
        text: beat.text,
        wordCount: beat.wordCount,
        isDialogue: beat.isDialogue,
        speakerId: beat.speakerId,
        environmentId: env.id,
        environmentLabel: env.label,
        environmentCategory: env.category,
        timeOfDay: beat.timeOfDay,
        timeOfDayLabel: beat.timeOfDayLabel,
        weather: beat.weather,
        propIds: beatPropAssets.map((p) => p.id),
        interactionId: interactionAsset ? interactionAsset.id : null,
        interactionLabel: interactionAsset ? interactionAsset.label : null,
        recommendedShots: stagingOverride?.recommendedShots || interactionAsset?.recommendedShots || null,
        performances,
        dependsOn: beat.dependsOn,
        transitionReason: beat.transitionReason,
        limitations: beatLimitations,
      });
    }

    return {
      castBindings,
      environments: Array.from(environmentBindings.values()),
      props: Array.from(propBindings.values()),
      matchedBeats,
      limitations,
    };
  }

  _bindCharacters(characters, eraId) {
    const humans = this.registry.getAll('humans-v2');
    const usedIds = new Set();

    return characters.map((char, idx) => {
      // Score all Human V2 rigs by gender, ageGroup, role/tags, preferring unused rigs for distinct actors
      let best = humans[0];
      let bestScore = -Infinity;

      for (const h of humans) {
        let score = 0;
        if (h.gender === char.gender) score += 10;
        else if (h.gender === 'neutral' && char.ageGroup === 'child') score += 12;
        else score -= 8;

        if ((h.ageGroups || []).includes(char.ageGroup)) score += 9;
        if (char.ageGroup === 'child' && h.id === 'hv2_child_neutral') score += 15;
        if (char.ageGroup === 'elder' && h.id.includes('elder')) score += 12;

        score += scoreByTags(h, [char.role, char.name.toLowerCase()]);
        if (char.role === 'formal' && h.id.includes('formal')) score += 5;
        if (char.role === 'worker' && h.id.includes('worker')) score += 7;
        if (!usedIds.has(h.id)) score += 3;

        if (score > bestScore) {
          bestScore = score;
          best = h;
        }
      }

      usedIds.add(best.id);

      // Distinct persistent outfit tint per character so two actors sharing a rig never look identical
      const paletteVariants = [
        { primary: '#2f3a47', secondary: '#dcd5c8', accent: '#6b4c3b' },
        { primary: '#4a3542', secondary: '#e4ddd2', accent: '#8f6a4d' },
        { primary: '#334a3f', secondary: '#cfd8d0', accent: '#5a4a38' },
        { primary: '#4e473c', secondary: '#ded7c9', accent: '#6d5c46' },
      ];
      const baseColors = idx === 0 && best.outfitColors ? best.outfitColors : paletteVariants[idx % paletteVariants.length];
      const eraColors = this._applyEraPalette(baseColors, eraId);

      return {
        characterId: char.id,
        name: char.name,
        gender: char.gender,
        ageGroup: char.ageGroup,
        role: char.role,
        appearance: char.appearance,
        wardrobeStyle: char.wardrobeStyle,
        assetId: best.id,
        assetLabel: best.label,
        uri: best.uri,
        heightMeters: best.heightMeters,
        skinTone: best.skinTone,
        hairColor: char.appearance.includes('gray_hair') || char.ageGroup === 'elder' ? '#c2c5c9' : best.hairColor,
        outfitColors: eraColors,
        accessories: this._resolveAccessories(char, eraId),
      };
    });
  }

  _applyEraPalette(colors, eraId) {
    if (eraId === 'imperial_19c' || eraId === 'ancient') {
      return { primary: '#3d332c', secondary: '#dfd4be', accent: '#7b5c3e' };
    }
    if (eraId === 'early_20c' || eraId === 'soviet_mid20c') {
      return { primary: '#3e453c', secondary: '#cfc9b8', accent: '#625644' };
    }
    return { ...colors };
  }

  _resolveAccessories(char, eraId) {
    const acc = [];
    if (char.appearance.includes('glasses')) acc.push('glasses');
    if (char.appearance.includes('hat') || (eraId === 'soviet_mid20c' && char.role === 'worker')) acc.push('hat');
    if (char.appearance.includes('scarf')) acc.push('scarf');
    if (char.role === 'formal' && eraId === 'imperial_19c') acc.push('cravat');
    if (char.role === 'medical') acc.push('badge');
    return acc;
  }

  _bindEnvironment(envId, eraId, limitations, beatIndex) {
    const direct = this.registry.getById('environments', envId);
    if (direct) return direct;

    // Fallback to era-compatible environment with explicit limitation log
    const all = this.registry.getAll('environments');
    const compatible = all.find((e) => (e.eras || []).includes(eraId)) || all[0];
    limitations.push({
      beatIndex,
      severity: 'alternative_staged',
      category: 'environment',
      code: 'ENV_NOT_IN_CATALOG',
      requestedConcept: envId,
      resolutionStrategy: 'era_compatible_environment',
      selectedAssetId: compatible.id,
      reason: `Окружение "${envId}" отсутствует в загруженных каталогах.`,
      stagingNote: `Выбрано ближайшее совместимое по эпохе окружение: ${compatible.label}.`,
    });
    return compatible;
  }

  _bindProp(propId, eraId, limitations, beatIndex) {
    const direct = this.registry.getById('props', propId);
    if (!direct) {
      limitations.push({
        beatIndex,
        severity: 'explicit_limitation',
        category: 'prop',
        code: 'PROP_NOT_IN_CATALOG',
        requestedConcept: propId,
        resolutionStrategy: 'omit_prop_no_random_substitute',
        reason: `Предмет "${propId}" не найден в каталоге ресурсов.`,
        stagingNote: 'Случайный предмет не подставляется; сцена строится на игре и взгляде персонажа.',
      });
      return null;
    }

    // Era anachronism guard: never put a smartphone or laptop in pre-late-20c eras
    if (direct.eras && !direct.eras.includes(eraId)) {
      const replacementId = propId === 'prop_smartphone'
        ? (['early_20c', 'soviet_mid20c'].includes(eraId) ? 'prop_vintage_phone' : 'prop_letter_document')
        : 'prop_letter_document';
      const replacement = this.registry.getById('props', replacementId);
      limitations.push({
        beatIndex,
        severity: 'alternative_staged',
        category: 'prop_era_guard',
        code: 'ANACHRONISTIC_PROP_REPLACED',
        requestedConcept: direct.label,
        selectedAssetId: replacement?.id || null,
        resolutionStrategy: 'era_authentic_prop',
        reason: `Предмет "${direct.label}" не соответствует эпохе ${eraId}.`,
        stagingNote: `Заменён на исторически достоверный предмет: ${replacement?.label || 'без предмета'}.`,
      });
      return replacement;
    }
    return direct;
  }

  _handleUnsupported(req, beat, emotionAsset) {
    const shotMap = {
      offscreen_reaction_closeup: ['CU', 'LOW_ANGLE'],
      offscreen_gaze_and_cutaway: ['MCU', 'WS'],
      dramatic_silhouette_reaction: ['LOW_ANGLE', 'CU'],
      explicit_limitation_shore: ['WS', 'MCU'],
      focused_principal_staging: ['MCU', 'TWO_SHOT'],
    };
    return {
      beatIndex: beat.index,
      beatId: beat.id,
      severity: req.alternativeStrategy === 'explicit_limitation_shore' ? 'explicit_limitation' : 'alternative_staged',
      category: req.category,
      code: req.code,
      requestedConcept: req.requestedConcept,
      matchedPhrase: req.matchedPhrase,
      resolutionStrategy: req.alternativeStrategy,
      recommendedShots: shotMap[req.alternativeStrategy] || ['MCU'],
      preservedEmotionId: emotionAsset.id,
      reason: `Сценарий требует "${req.requestedConcept}" («${req.matchedPhrase}»), но этот ресурс не входит в текущую библиотеку.`,
      stagingNote: req.stagingNote,
    };
  }
}
