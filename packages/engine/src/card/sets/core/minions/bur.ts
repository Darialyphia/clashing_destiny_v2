import dedent from 'dedent';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { onMoveTrait } from '../../../../ai/minion-traits';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  CARDS_DRAWN: 1
};

export const bur: MinionBlueprint = {
  id: 'bur',
  name: 'Bur',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>.
  <rt-trigger>On Retreat</rt-trigger> Draw a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/bur'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_sai_attack_swing',
    dealDamage: 'sfx_neutral_sai_attack_impact',
    takeDamage: 'sfx_neutral_sai_hit',
    death: 'sfx_neutral_sai_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        fromlocation: 'battlefield',
        location: 'base',
        async handler() {
          await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait(
      (_game, { player }) => {
        const { isHandFull, remainingCardsInMainDeck } = player.cardManager;
        return isHandFull
          ? 0
          : evaluateCardsGained(
              player,
              player,
              Math.min(CONFIG.CARDS_DRAWN, remainingCardsInMainDeck)
            );
      },
      { from: 'battlefield', to: 'base' }
    )
  )
};
