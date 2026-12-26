import dedent from 'dedent';
import { evaluateExhaust, isStunned } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onKillTrait } from '../../../../ai/minion-traits';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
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
  <rt-trigger>On Kill</rt-trigger> If the destroyed minion was <rt-keyword>Stunned</rt-keyword>, ready me.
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

    const ready = async () => {
      if (!card.isAlive) return;
      await game.emit(
        GAME_EVENTS.CARD_EFFECT_TRIGGERED,
        new CardEffectTriggeredEvent({
          card,
          message: 'Sleet Dasher readies itself.'
        })
      );
      await card.wakeUp();
    };

    // the stun is gone by the time On Kill triggers: it has to be checked before
    let wasStunned = false;
    let isWaitingForCombat = false;
    await card.modifiers.add(
      new OnKillModifier<MinionCard>(game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => event.data.source.equals(card),
            handler: event => {
              wasStunned = event.data.card.modifiers.has(StunnedModifier);
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            filter: () => isWaitingForCombat,
            async handler() {
              isWaitingForCombat = false;
              await ready();
            }
          })
        ],
        async handler() {
          if (!wasStunned) return;
          // the attacker is only exhausted once the damage is dealt: readying it before would be lost
          if (game.combatSystem.isCombatOngoing) {
            isWaitingForCombat = true;
            return;
          }
          await ready();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // ready again after the attack: it does not lose the threat attacking exhausts away
    onKillTrait((game, card, target) =>
      isStunned(target) ? -evaluateExhaust(game, card.player, card) : 0
    )
  )
};
