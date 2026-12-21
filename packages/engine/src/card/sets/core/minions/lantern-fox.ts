import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { phoenixFire } from '../spells/phoenix-fire';

export const lanternFox: MinionBlueprint = {
  id: 'lantern-fox',
  name: 'Lantern Fox',
  description: dedent /*html*/ `
  When I take damage and survive, adda <rt-card>Phoenix Fire</rt-card> to your hand.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lantern-fox'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f2_lanternfox_attack_swing',
    dealDamage: 'sfx_f2_lanternfox_attack_impact',
    takeDamage: 'sfx_f2_lanternfox_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('lantern-fox-draw-on-damage', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE,
            filter: event => event.data.card.equals(card) && !event.data.isFatal,
            async handler() {
              if (!card.isOnBoard) return;
              const pf = await card.player.generateCard(
                phoenixFire.id,
                card.isFoil,
                card.foilEffectId
              );
              await card.player.cardManager.addToHand(pf);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
