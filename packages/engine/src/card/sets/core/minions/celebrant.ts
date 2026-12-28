import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, emptyBoardSpaceTargetRules } from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  MANA_COST: 1
};

export const celebrant: MinionBlueprint = {
  id: 'celebrant',
  name: 'Celebrant',
  description: dedent /*html*/ `
  When you see me while <rt-keyword>Predicting</rt-keyword>, you may pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to summon me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/celebrant'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_bloodtearalchemist_attack_swing',
    dealDamage: 'sfx_neutral_bloodtearalchemist_attack_impact',
    takeDamage: 'sfx_neutral_bloodtearalchemist_hit',
    death: 'sfx_neutral_bloodtearalchemist_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('celebrant', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.PLAYER_AFTER_PREDICT,
            filter: event =>
              event.data.seenCards.some(seen => seen.equals(card)) &&
              card.location === CARD_LOCATIONS.MAIN_DECK &&
              card.player.canSpendMana(CONFIG.MANA_COST) &&
              card.hasAvailablePosition,
            async handler() {
              const shouldPay = await askMandatoryYesNoQuestion({
                game,
                card,
                // one per copy: the client tells questions asked in a row apart by their id
                questionId: `celebrant-summon-${card.id}`,
                // always worth it for that price; saving the mana for another card is not evaluated
                aiChoice: 'yes',
                label: `Pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to summon Celebrant ?`
              });
              if (!shouldPay) return;

              // the same spaces as when it is played: its base, and battlefields like Tideworn Harbor
              const positions = card.potentialSummonPositions;
              const targetResult = await emptyBoardSpaceTargetRules.getTargets({
                game,
                card,
                label: 'Select position to summon Celebrant',
                predicate: space => positions.includes(space),
                canCancel: false,
                aiHints: {
                  shouldPick: space =>
                    1 + card.blueprint.aiHints.shouldSummonAt(game, card, space)
                }
              });
              if (targetResult.cancelled) return;
              const [space] = targetResult.result.spaces;
              if (!space) return;

              await card.player.spendMana(CONFIG.MANA_COST);
              await card.playImmediatelyAt(space, { shouldExhaust: false });
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Celebrant joins from the deck.'
                })
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
