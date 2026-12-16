import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDestroy } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const isDamaged = (minion: MinionCard) => minion.remainingHp < minion.maxHp;

// the destruction is mandatory: with only allies to destroy, the minion is not worth playing
const execute: MinionTargeting = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isDamaged),
  evaluate: (game, card, target) => evaluateDestroy(game, card.player, target)
};

export const purgatos: MinionBlueprint = {
  id: 'purgatos',
  name: 'Purgatos',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Destroy a damaged minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/purgatos'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_dancingblades_attack_swing',
    dealDamage: 'sfx_neutral_golemdragonbone_impact',
    takeDamage: 'sfx_neutral_dancingblades_hit',
    death: 'sfx_neutral_golemdragonbone_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          if (!singleMinionTargetRules.canPlay(game, card, isDamaged)) return;

          const targetResult = await singleMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select a damaged minion to destroy',
            predicate: isDamaged,
            canCancel: false,
            timeoutFallback: [],
            aiHints: {
              shouldPick: pickTarget(execute)
            }
          });

          if (targetResult.cancelled) return;

          const target = targetResult.result.cards[0];
          if (!target) return;
          await target.destroy(card);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, onEnterTargetTrait(execute))
};
