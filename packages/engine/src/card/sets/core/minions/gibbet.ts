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
import { defaultCardArt } from '../../../card-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { onDestroyedEvaluation } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

const CONFIG = {
  MANA_COST: 1
};

export const gibbet: MinionBlueprint = {
  id: 'gibbet',
  name: 'Gibbet',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing> Pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to summon this from your discard pile.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/gibbet'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_fog_attack_swing',
    dealDamage: 'sfx_neutral_fog_attack_impact',
    takeDamage: 'sfx_neutral_fog_hit',
    death: 'sfx_neutral_fog_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('gibbet', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            filter: () =>
              card.location === CARD_LOCATIONS.DISCARD_PILE &&
              card.player.canSpendMana(CONFIG.MANA_COST),
            async handler() {
              const space = card.player.boardSide.base.find(space => space.isEmpty);
              if (!space) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Gibbet comes back from the discard pile.'
                })
              );
              // not asked: the mana left is lost at the end of the turn anyway
              await card.player.spendMana(CONFIG.MANA_COST);
              await card.playImmediatelyAt(space, { shouldExhaust: false });
            }
          }),
          // losing me is softened by my return, without the buffs I had, if it can be paid for
          onDestroyedEvaluation(game, card, player =>
            card.player.canSpendMana(CONFIG.MANA_COST)
              ? evaluateMinionSummoned(card.player, player, card.blueprint)
              : 0
          )
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
