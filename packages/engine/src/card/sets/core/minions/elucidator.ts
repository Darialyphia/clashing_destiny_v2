import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { InstantMoveModifier } from '../../../../modifier/modifiers/instant-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

const CONFIG = {
  CARDS_RESERVED: 1
};

export const elucidator: MinionBlueprint = {
  id: 'elucidator',
  name: 'Elucidator',
  description: dedent /*html*/ `
  <rt-keyword>Instant Move</rt-keyword>.
  <rt-trigger>On Enter</rt-trigger> Your opponent <rt-keyword>Reserves</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/elucidator'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_f1_oserix_attack_swing',
    dealDamage: 'sfx_f1_oserix_attack_impact',
    takeDamage: 'sfx_f1_oserix_hit',
    death: 'sfx_f1_oserix_death'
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
  atk: 5,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new InstantMoveModifier(game, card));
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.player.opponent.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // a drawback: the opponent gets a card next turn
    onEnterTrait((_game, card) =>
      evaluateCardsGained(card.player.opponent, card.player, CONFIG.CARDS_RESERVED)
    )
  )
};
