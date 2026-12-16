import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_LEAD: 3
};

export const dreamgazer: MinionBlueprint = {
  id: 'dreamgazer',
  name: 'Dreamgazer',
  description: dedent /*html*/ `
  When your opponent scores at a battlefield and has at least ${CONFIG.INFLUENCE_LEAD} more influence than you there, summon me there from your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dreamgazer'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_neutral_monsterdreamoracle_attack_swing',
    dealDamage: 'sfx_neutral_monsterdreamoracle_attack_impact',
    takeDamage: 'sfx_neutral_monsterdreamoracle_hit',
    death: 'sfx_neutral_monsterdreamoracle_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('dreamgazer-ambush', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter: event =>
              card.location === CARD_LOCATIONS.HAND && event.data.card.isEnemy(card),
            async handler(event) {
              const enemyBattlefield = event.data.battlefield;
              const myBattlefield = enemyBattlefield.opponentBattlefield;
              const lead =
                enemyBattlefield.commandmentScore - myBattlefield.commandmentScore;
              if (lead < CONFIG.INFLUENCE_LEAD) return;

              const space = myBattlefield.spaces.find(candidate => candidate.isEmpty);
              if (!space) return;

              await card.playImmediatelyAt(space, { shouldExhaust: false });
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Dreamgazer answers the call.'
                })
              );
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
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
