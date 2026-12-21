import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { HatchModifier } from '../../../../modifier/modifiers/hatch.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { getHatchling } from '../../../egg-utils';

export const omniseer: MinionBlueprint = {
  id: 'omniseer',
  name: 'Omniseer',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Your <rt-card>Eggs</rt-card> hatch now.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/omniseer'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_silitharveteran_attack_swing',
    dealDamage: 'sfx_neutral_silitharveteran_attack_impact',
    takeDamage: 'sfx_neutral_silitharveteran_hit',
    death: 'sfx_neutral_silitharveteran_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 5,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const hatches = card.player.minions
            .map(minion => minion.modifiers.get(HatchModifier))
            .filter(hatch => !!hatch);
          for (const hatch of hatches) {
            await hatch.hatch();
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // each Egg gives its minion a turn early: what it is worth ready now rather than next turn
    onEnterTrait((_game, card) =>
      card.player.minions.reduce((total, minion) => {
        const blueprint = getHatchling(minion);
        if (!blueprint) return total;
        return (
          total +
          evaluateMinionSummoned(card.player, card.player, blueprint) -
          evaluateMinionSummoned(card.player, card.player, blueprint, { exhausted: true })
        );
      }, 0)
    )
  )
};
