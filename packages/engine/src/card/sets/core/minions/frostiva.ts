import dedent from 'dedent';
import {
  evaluateDestroy,
  evaluateMinionThreatForAttack,
  isStunned,
  predictCombat
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEngageTrait } from '../../../../ai/minion-traits';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

// moving there then attacking takes two actions
const ATTACK_AFTER_MOVE_MODIFIER = 0.75;

export const frostiva: MinionBlueprint = {
  id: 'frostiva',
  name: 'Frostiva',
  description: dedent /*html*/ `
  When I attack a <rt-keyword>Stunned</rt-keyword> enemy, destroy it before battle.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frostiva'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f3_anubis_attack_swing',
    dealDamage: 'sfx_spell_icepillar',
    takeDamage: 'sfx_f6_ghostwolf_hit',
    death: 'sfx_f3_anubis_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('frostiva', game, card, {
        mixins: [
          // not when the attack is declared: that would call the attack off, without exhausting it
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.BEFORE_RESOLVE_COMBAT,
            filter: event =>
              event.data.attacker.equals(card) &&
              event.data.target.isEnemy(card) &&
              event.data.target.modifiers.has(StunnedModifier),
            async handler(event) {
              const { target } = event.data;
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Frostiva destroys ${target.blueprint.name}.`
                })
              );
              await target.destroy(card);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    {
      // destroyed before the strikes: whatever its stats are, it does not retaliate
      shouldAttack: (game, card, target, base) =>
        isStunned(target)
          ? evaluateMinionThreatForAttack(game, card, target, {
              targetHpBonus: -target.remainingHp,
              targetAtkBonus: -target.atk
            })
          : base
    },
    onEngageTrait((game, card, space) =>
      Math.max(
        0,
        ...card.player.enemyMinions
          .filter(
            enemy =>
              enemy.location === space.position.zone &&
              isStunned(enemy) &&
              enemy.canBeAttacked(card) &&
              // already counted: any minion moves to destroy an enemy with its attack
              !predictCombat(card, enemy).targetDies
          )
          .map(
            enemy =>
              evaluateDestroy(game, card.player, enemy) * ATTACK_AFTER_MOVE_MODIFIER
          )
      )
    )
  )
};
