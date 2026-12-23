import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

const getEmptySpaceOnOtherBattlefield = (card: MinionCard) => {
  if (!card.isOnBattlefield) return;
  const { leftBattlefield, rightBattlefield } = card.player.boardSide;
  const otherBattlefield =
    card.location === CARD_LOCATIONS.LEFT_BATTLEFIELD
      ? rightBattlefield
      : leftBattlefield;

  return otherBattlefield.spaces.find(space => space.isEmpty);
};

// false for the copies it summons. An On Attack effect given by another card doesn't count
const canSummonCopy = (card: MinionCard) =>
  card.modifiers.list.some(
    modifier => modifier instanceof OnAttackModifier && modifier.sources.has(card)
  );

export const mirageDancer: MinionBlueprint = {
  id: 'mirage-dancer',
  name: 'Mirage Dancer',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> Summon a copy of me with <rt-keyword>Ephemeral</rt-keyword> on the other battlefield without this effect.
  `,
  dynamicDescription(_game, card) {
    if (canSummonCopy(card as MinionCard)) return this.description as string;
    return dedent /*html*/ `
  <rt-keyword>Ephemeral</rt-keyword>.
  `;
  },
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
          const space = getEmptySpaceOnOtherBattlefield(card);
          if (!space) return;

          const copy = await card.player.generateCard<MinionCard>(
            card.blueprintId,
            card.isFoil,
            card.foilEffectId
          );
          await copy.modifiers.remove(OnAttackModifier);
          await copy.modifiers.add(new EphemeralModifier(game, card));
          await copy.playImmediatelyAt(space, { shouldExhaust: false });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // the copy is Ephemeral: it is only around this turn
    shouldAttack: (_game, card, _target, base) =>
      canSummonCopy(card) && getEmptySpaceOnOtherBattlefield(card)
        ? base +
          evaluateMinionSummoned(card.player, card.player, card.blueprint, {
            thisTurnOnly: true
          })
        : base
  })
};
