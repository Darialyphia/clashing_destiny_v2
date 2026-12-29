import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  MANA_COST: 1,
  INFLUENCE_STOLEN: 1
};

export const fourWindsMagi: MinionBlueprint = {
  id: 'four-winds-magi',
  name: 'Four Winds Magi',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When you play a spell, you may pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to steal ${CONFIG.INFLUENCE_STOLEN} Influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/four-winds-magi'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_mage4winds_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_mage4winds_hit',
    death: 'sfx_f2_mage4winds_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('four-winds-magi', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_PLAY,
            filter(event) {
              return (
                isSpell(event.data.card) &&
                event.data.card.isAlly(card) &&
                card.player.canSpendMana(CONFIG.MANA_COST)
              );
            },
            async handler() {
              const shouldPay = await askMandatoryYesNoQuestion({
                game,
                card,
                questionId: 'four-winds-magi-steal',
                aiChoice: 'yes',
                label: `Pay <rt-mana>${CONFIG.MANA_COST}</rt-mana> to steal ${CONFIG.INFLUENCE_STOLEN} Influence ?`
              });
              if (!shouldPay) return;

              await card.player.spendMana(CONFIG.MANA_COST);
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Four Winds Magi effect triggered.'
                })
              );
              await card.battlefield?.gainScore(CONFIG.INFLUENCE_STOLEN);
              await card.battlefield?.opponentBattlefield?.loseScore(
                CONFIG.INFLUENCE_STOLEN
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
