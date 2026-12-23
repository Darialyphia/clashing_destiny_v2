import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { windDervish } from './wind-dervish';

const getEmptySpaceHere = (card: MinionCard) =>
  card.battlefield?.spaces.find(space => space.isEmpty);

export const mirageDancer: MinionBlueprint = {
  id: 'mirage-dancer',
  name: 'Mirage Dancer',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> Summon a <rt-card>Wind Dervish</rt-card> here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mirage-dancer'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_f6_voiceofthewind_attack_impact',
    dealDamage: 'sfx_neutral_prophetofthewhite_impact',
    takeDamage: 'sfx_neutral_prophetofthewhite_hit',
    death: 'sfx_neutral_prophetofthewhite_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler() {
          const space = getEmptySpaceHere(card);
          if (!space) return;

          const dervish = await card.player.generateCard<MinionCard>(
            windDervish.id,
            card.isFoil,
            card.foilEffectId
          );
          await dervish.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // the Dervish is Ephemeral: it is only around this turn
    shouldAttack: (_game, card, _target, base) =>
      getEmptySpaceHere(card)
        ? base +
          evaluateMinionSummoned(card.player, card.player, windDervish, {
            thisTurnOnly: true
          })
        : base
  })
};
