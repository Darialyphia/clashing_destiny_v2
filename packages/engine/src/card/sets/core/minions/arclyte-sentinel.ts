import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import type { MinionCard } from '../../../entities/minion.entity';

export const arclyteSentinel: MinionBlueprint = {
  id: 'arclyte-sentinel',
  name: 'Arclyte Sentinel',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may give another minion +0/+2/-2.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/arclyte-sentinel'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const predicate = (minion: MinionCard) => !minion.equals(card);
          if (!singleMinionTargetRules.canPlay(game, card, predicate)) return;

          const targetResult = await singleMinionTargetRules.getTargets({
            game,
            card,
            canCancel: true,
            label: 'Select a minion to give +0/+2/-2',
            predicate,
            timeoutFallback: [],
            aiHints: {
              shouldPick: () => 1
            }
          });
          if (targetResult.cancelled) return;

          const target = targetResult.result.cards[0];
          if (!target) return;

          await target.modifiers.add(
            new SimpleStatsBuffModifier('arclyte-sentinel-buff', game, card, {
              cmd: 0,
              atk: 2,
              hp: -2,
              isUnique: false
            })
          );
          await target.checkHp(card);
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
