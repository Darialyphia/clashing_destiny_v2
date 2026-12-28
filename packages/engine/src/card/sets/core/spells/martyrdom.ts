import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCommandmentGain, evaluateDestroy } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

// trades an ally for influence: only worth it if the influence matters more than the minion
const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    evaluateCommandmentGain(game, card.player, target.battlefield!.zone, target.atk, {
      excluded: [target]
    })
};

export const martyrdom: SpellBlueprint<MinionCard> = {
  id: 'martyrdom',
  name: 'Martyrdom',
  description: dedent /*html*/ `
  Destroy a minion at a battlefield. Its controller gains influence here equal to the minion's attack.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/martyrdom'),
  sounds: {
    play: 'sfx_spell_martyrdom'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f1_martyrdom', animation: 'default', offset: { x: 0, y: 60 } },
        { type: 'light', color: '#ffa03c', duration: 2000 },
        {
          sprite: 'fx_martyrdom',
          animation: 'default',
          offset: { x: 0, y: 11.25 },
          additive: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: {
        shouldPick: pickTarget(targeting)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const attack = target.atk;
    const battlefield = target.battlefield;
    await target.destroy(card);
    if (battlefield) {
      await battlefield.gainScore(attack);
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
