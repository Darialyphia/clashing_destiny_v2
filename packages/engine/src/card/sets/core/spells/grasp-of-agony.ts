import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { Modifier } from '../../../../modifier/modifier.entity';
import { VulnerableModifier } from '../../../../modifier/modifiers/vulnerable.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { evaluateAoeDamage, evaluateStatBuff } from '../../../../ai/evaluation';
import { getMinionsAt, onDestroyedEvaluation } from '../../../../ai/minion-traits';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  VULNERABLE: 1,
  DAMAGE: 2
};

// the damage only happens if the target dies while its allies are still around
const DEATH_CHANCE = 0.5;

const getAlliesHere = (minion: MinionCard) =>
  minion.battlefield
    ? getMinionsAt(minion.player, minion.battlefield.zone).filter(
        ally => !ally.equals(minion)
      )
    : [];

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateStatBuff(game, card.player, target, { hp: -CONFIG.VULNERABLE }) +
    DEATH_CHANCE *
      evaluateAoeDamage(
        game,
        card.player,
        () => new AbilityDamage(CONFIG.DAMAGE),
        getAlliesHere(target)
      )
};

class GraspOfAgonyModifier extends Modifier<MinionCard> {
  constructor(game: Game, card: AnyCard, target: MinionCard) {
    super('grasp-of-agony', game, card, {
      name: 'Grasp of Agony',
      description: () => `On Destroyed: deal ${this.damage} damage to my allies here.`,
      icon: 'icons/keyword-on-death',
      isUnique: true,
      mixins: [
        new RemoveOnLeaveBoardModifierMixin(game),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
          filter: event => event.data.card.equals(target),
          handler: () => this.prepareDamage(game, card)
        }),
        onDestroyedEvaluation(game, target, player =>
          evaluateAoeDamage(
            game,
            player,
            () => new AbilityDamage(this.damage),
            getAlliesHere(target)
          )
        )
      ]
    });
  }

  private get damage() {
    return CONFIG.DAMAGE * this.stacks;
  }

  /**
   * the allies are known while the minion is still on the board, and damaged once it is gone:
   * two grasped minions would otherwise destroy each other again while they are dying
   */
  private prepareDamage(game: Game, card: AnyCard) {
    const { target, damage } = this;
    const allies = getAlliesHere(target);

    const unsubscribe = game.on(GAME_EVENTS.CARD_AFTER_DESTROY, async event => {
      if (!event.data.card.equals(target)) return;
      unsubscribe();
      if (!allies.some(ally => ally.isAlive)) return;

      await game.emit(
        GAME_EVENTS.CARD_EFFECT_TRIGGERED,
        new CardEffectTriggeredEvent({
          card: target,
          message: `Grasp of Agony deals ${damage} damage.`
        })
      );
      for (const ally of allies) {
        await ally.takeDamage(card, new AbilityDamage(damage));
      }
    });
  }
}

export const graspOfAgony: SpellBlueprint<MinionCard> = {
  id: 'grasp-of-agony',
  name: 'Grasp of Agony',
  description: dedent /*html*/ `
  Give an enemy minion <rt-keyword>Vulnerable ${CONFIG.VULNERABLE}</rt-keyword> and "<rt-trigger>On Destroyed</rt-trigger> Deal ${CONFIG.DAMAGE} damage to my allies here.".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/grasp-of-agony'),
  sounds: {
    play: 'sfx_spell_graspofagony'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f4_nethersummoning',
          animation: 'default',
          offset: { x: 0, y: 35 }
        },
        { type: 'light', color: '#e100ff', duration: 3120 },
        { sprite: 'fx_f4_curseofagony', animation: 'default', offset: { x: 0, y: 25 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.modifiers.add(
      new VulnerableModifier(game, card, { amount: CONFIG.VULNERABLE })
    );
    await target.modifiers.add(new GraspOfAgonyModifier(game, card, target));
  },
  aiHints: targetedSpellPersona(targeting)
};
