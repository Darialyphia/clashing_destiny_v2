import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import type { MinionCard } from '../../../entities/minion.entity';

export const mirkbloodDevourer: MinionBlueprint = {
  id: 'mirkblood-devourer',
  name: 'Mirkblood Devourer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may destroy another ally minion. If you do, I gain its Attack and Health.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mirkblood-devourer'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const predicate = (minion: MinionCard) => !minion.equals(card);
          if (!singleAllyMinionTargetRules.canPlay(game, card, predicate)) return;

          const result = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            predicate,
            canCancel: true,
            label: 'Select an ally minion to devour',
            aiHints: {
              shouldPick: () => 0
            },
            timeoutFallback: []
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;

          // read stats before destroying, modifiers are removed on destroy
          const atk = target.atk;
          const hp = target.remainingHp;
          await target.destroy(card);

          await card.modifiers.add(
            new SimpleStatsBuffModifier('mirkblood-devourer-buff', game, card, {
              cmd: 0,
              atk,
              hp
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
