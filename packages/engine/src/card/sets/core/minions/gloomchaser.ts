import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { wraithling } from './wraithling';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

export const gloomchaser: MinionBlueprint = {
  id: 'gloomchaser',
  name: 'Gloomchaser',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Summon a <rt-card>Wraithling</rt-card> in your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/gloomchaser'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_neutral_darkharbinger_attack_swing',
    dealDamage: 'sfx_neutral_darkharbinger_impact',
    takeDamage: 'sfx_neutral_darkharbinger_hit',
    death: 'sfx_neutral_darkharbinger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const space = card.player.boardSide.base.find(space => space.isEmpty);
          if (!space) return;

          const token = await card.player.generateCard<MinionCard>(
            wraithling.id,
            card.isFoil,
            card.foilEffectId
          );
          await token.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) => {
      // Gloomchaser takes a space in the base too
      const emptySpaces = card.player.boardSide.base.filter(space => space.isEmpty);
      if (emptySpaces.length < 2) return 0;
      return evaluateMinionSummoned(card.player, card.player, wraithling);
    })
  )
};
