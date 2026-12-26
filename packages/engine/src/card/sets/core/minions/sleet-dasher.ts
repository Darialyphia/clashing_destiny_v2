import dedent from 'dedent';
import { evaluateExhaust, isStunned, predictCombat } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const sleetDasher: MinionBlueprint = {
  id: 'sleet-dasher',
  name: 'Sleet Dasher',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>.
  After I attack a <rt-keyword>Stunned</rt-keyword> minion, ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sleet-dasher'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_boreanbear_attack_swing',
    dealDamage: 'sfx_f6_boreanbear_attack_impact',
    takeDamage: 'sfx_f6_boreanbear_hit',
    death: 'sfx_f6_boreanbear_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));

    // the damage of the attack ends the stun: it has to be checked before
    let isTargetStunned = false;
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('sleet-dasher', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.BEFORE_RESOLVE_COMBAT,
            filter: event => event.data.attacker.equals(card),
            handler: event => {
              isTargetStunned = event.data.target.modifiers.has(StunnedModifier);
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            filter: event =>
              event.data.attacker.equals(card) && isTargetStunned && card.isAlive,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Sleet Dasher readies itself.'
                })
              );
              await card.wakeUp();
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // ready again after the attack: it does not lose the threat attacking exhausts away
    shouldAttack: (game, card, target, base) =>
      isStunned(target) && !predictCombat(card, target).attackerDies
        ? base - evaluateExhaust(game, card.player, card)
        : base
  })
};
