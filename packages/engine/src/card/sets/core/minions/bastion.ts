import dedent from 'dedent';
import { GAME_EVENTS } from '../../../../game/game.events';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  STUN: 2
};

export const bastion: MinionBlueprint = {
  id: 'bastion',
  name: 'Bastion',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When a minion is summoned, <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/bastion'),
  sounds: {
    play: 'sfx_spell_divineblood',
    attack: 'sfx_neutral_spiritscribe_attack_swing',
    dealDamage: 'sfx_neutral_spiritscribe_impact',
    takeDamage: 'sfx_neutral_spiritscribe_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 5,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('bastion-stun', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.MINION_SUMMONED,
            // it was not there yet when it entered itself
            filter: event => !event.data.card.equals(card),
            async handler(event) {
              await event.data.card.modifiers.add(
                new StunnedModifier(game, card, { amount: CONFIG.STUN })
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // the actions its effect denies to each player are not evaluated
  aiHints: defaultAIMinion
};
