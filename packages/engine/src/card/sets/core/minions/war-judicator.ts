import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { zealTrait } from '../../../../ai/minion-traits';
import { evaluateCardsGained } from '../../../../ai/evaluation';

const CONFIG = {
  ZEAL: 3,
  CARDS_RESERVED: 1
};

export const warJudicator: MinionBlueprint = {
  id: 'war-judicator',
  name: 'War Judicator',
  description: dedent /*html*/ `
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: <rt-timing>End of Turn</rt-timing>: <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/war-judicator'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_f5_vindicator_attack_impact',
    dealDamage: 'sfx_neutral_grimrock_attack_impact',
    takeDamage: 'sfx_neutral_grimrock_hit',
    death: 'sfx_neutral_grimrock_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('war-judicator-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [
          new Modifier<MinionCard>('war-judicator-end-of-turn-reserve', game, card, {
            mixins: [
              new GameEventModifierMixin(game, {
                eventName: GAME_EVENTS.TURN_END,
                async handler() {
                  await game.emit(
                    GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                    new CardEffectTriggeredEvent({
                      card,
                      message: 'War Judicator reserves a card.'
                    })
                  );
                  await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
                }
              })
            ]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    zealTrait(CONFIG.ZEAL, (game, card) =>
      evaluateCardsGained(card.player, card.player, CONFIG.CARDS_RESERVED)
    )
  )
};
