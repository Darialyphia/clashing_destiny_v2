import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import {
  BATTLEFIELD_ZONES,
  evaluateManaGained,
  type BattlefieldZone
} from '../../../../ai/evaluation';

const CONFIG = {
  DISCOUNT: 1,
  DAMAGE: 1
};

// it only makes them cheaper from a battlefield
const evaluateDiscountAt = (card: MinionCard, zone: string | null | undefined) => {
  if (!BATTLEFIELD_ZONES.includes(zone as BattlefieldZone)) return 0;
  return evaluateManaGained(
    card.player,
    card.player,
    CONFIG.DISCOUNT * card.player.cardManager.hand.filter(isMinion).length
  );
};

export const kujata: MinionBlueprint = {
  id: 'kujata',
  name: 'Kujata',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> Your minions cost ${CONFIG.DISCOUNT} less.
  When you play a minion, deal ${CONFIG.DAMAGE} damage to it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kujata'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_f5_kujata_attack_swing',
    dealDamage: 'sfx_f5_kujata_attack_impact',
    takeDamage: 'sfx_f5_kujata_hit',
    death: 'sfx_f5_kujata_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('kujata', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.isAlly(card) &&
              candidate.location === CARD_LOCATIONS.HAND,
            getModifiers: () => [
              new SimpleManacostModifier('kujata-discount', game, card, {
                amount: -CONFIG.DISCOUNT
              })
            ]
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            filter: event =>
              isMinion(event.data.card) &&
              !event.data.card.equals(card) &&
              event.data.card.isAlly(card) &&
              event.data.card.isOnBoard,
            async handler(event) {
              const played = event.data.card as MinionCard;
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Kujata deals ${CONFIG.DAMAGE} damage to ${played.blueprint.name}.`
                })
              );
              await played.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // the minions it makes cheaper; the damage barely scratches big bodies
    getAbilityThreat: (_game, card, base) =>
      base + evaluateDiscountAt(card, card.location),
    shouldMove: (_game, card, space, base) =>
      base +
      evaluateDiscountAt(card, space.position.zone) -
      evaluateDiscountAt(card, card.location)
  })
};
