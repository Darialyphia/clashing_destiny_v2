import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onMoveTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

export const flutterCrane: MinionBlueprint = {
  id: 'flutter-crane',
  name: 'Flutter Crane',
  description: dedent /*html*/ `
  <rt-trigger>On Move</rt-trigger> Reserve a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/fluttercrane'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_sunseer_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_neutral_sunseer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          await card.player.cardManager.drawIntoReserve(1);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait((game, card) => evaluateCardsGained(card.player, card.player))
  )
};
