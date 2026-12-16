import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CombatDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_STOLEN: 1
};

export const aymaraHealer: MinionBlueprint = {
  id: 'aymara-healer',
  name: 'Aymara Healer',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> When I take combat damage, steal ${CONFIG.INFLUENCE_STOLEN} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/aymara-healer'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f3_aymarahealer_attack_swing',
    dealDamage: 'sfx_f3_aymarahealer_impact',
    takeDamage: 'sfx_f3_aymarahealer_hit',
    death: 'sfx_f3_aymarahealer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>(
        'aymara-healer-influence-steal',
        game,
        card,
        {
          mixins: [
            new GameEventModifierMixin(game, {
              eventName: GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE,
              filter(event) {
                return (
                  event.data.card.equals(card) &&
                  event.data.damage instanceof CombatDamage
                );
              },
              async handler() {
                await card.battlefield?.opponentBattlefield?.loseScore(
                  CONFIG.INFLUENCE_STOLEN
                );
                await card.battlefield?.gainScore(CONFIG.INFLUENCE_STOLEN);
              }
            })
          ]
        }
      )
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
