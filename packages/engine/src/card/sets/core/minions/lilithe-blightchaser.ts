import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { wraithling } from './wraithling';
import { onEngageTrait } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

export const lilitheBlightchaser: MinionBlueprint = {
  id: 'lilithe-blightchaser',
  name: 'Lilithe Blightchaser',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>
  <rt-trigger>On Engage</rt-trigger> Summon a <rt-card>Wraithling</rt-card> in each of your empty spaces here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lilithe-blightchaser'),
  sounds: {
    play: 'sfx_spell_fractalreplication',
    attack: 'sfx_f4_general_attack_swing',
    dealDamage: 'sfx_f4_general_attack_impact',
    takeDamage: 'sfx_f4_general_hit',
    death: 'sfx_f1_elyxstormblade_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'base',
        tolocation: 'battlefield',
        async handler() {
          for (const space of card.battlefield?.spaces ?? []) {
            if (!space.isEmpty) continue;

            const token = await card.player.generateCard<MinionCard>(
              wraithling.id,
              card.isFoil,
              card.foilEffectId
            );
            await token.playImmediatelyAt(space, { shouldExhaust: false });
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) => {
      const emptySpaces =
        space.battlefield?.spaces.filter(other => other.isEmpty && other !== space) ?? [];
      return (
        emptySpaces.length * evaluateMinionSummoned(card.player, card.player, wraithling)
      );
    })
  )
};
