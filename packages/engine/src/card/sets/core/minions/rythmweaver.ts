import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { discardFromHand } from '../../../card-actions-utils';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const rythmweaver: MinionBlueprint = {
  id: 'rythmweaver',
  name: 'Rythmweaver',
  description: dedent /*html*/ `
  <rt-trigger>On Move</rt-trigger> Discard a card, then draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/rythmweaver'),
  sounds: {
    play: 'sfx_neutral_ubo_attack_swing',
    attack: 'sfx_neutral_prophetofthewhite_attack_swing',
    dealDamage: 'sfx_neutral_prophetofthewhite_impact',
    takeDamage: 'sfx_neutral_prophetofthewhite_hit',
    death: 'sfx_neutral_prophetofthewhite_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 1,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          if (card.player.cardManager.hand.length === 0) return;
          await discardFromHand(game, card, { min: 1, max: 1 });
          await card.player.cardManager.draw(1);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
