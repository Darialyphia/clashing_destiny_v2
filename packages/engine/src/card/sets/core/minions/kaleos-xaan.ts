import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

export const kaleosXaan: MinionBlueprint = {
  id: 'kaleos-xaan',
  name: 'Kaleos Xaan',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty 2</rt-keyword>.
  <rt-keyword>Stealth</rt-keyword>, <rt-keyword>Flanking</rt-keyword>.
  <rt-timing>Once per turn</rt-timing>When you play a Spell, ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kaleos-xaan'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_f2general_attack_swing',
    dealDamage: 'sfx_f2general_attack_impact_3',
    takeDamage: 'sfx_f2general_hit_2',
    death: 'sfx_f2general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new StealthModifier(game, card));
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: 2 }));

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('kaleos-spell-trigger', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            filter: event => event.data.card.isAlly(card) && isSpell(event.data.card),
            frequencyPerGameTurn: 1,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({ card, message: 'Kaleos Xaan wakes up!' })
              );
              await card.wakeUp();
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
