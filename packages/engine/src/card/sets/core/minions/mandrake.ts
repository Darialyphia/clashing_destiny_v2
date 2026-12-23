import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, isMinion } from '../../../card-utils';
import type { CardAfterDestroyEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { defaultAIMinion } from '../../../../ai/hint-personas';

const CONFIG = {
  DISCOUNT_PER_DEATH: 1
};

const getAlliesDestroyed = (card: MinionCard) =>
  card.player.eventTracker
    .getEventsByName(GAME_EVENTS.CARD_AFTER_DESTROY)
    .filter(event => {
      const destroyed = (event.data.event as CardAfterDestroyEvent).data.card;
      return isMinion(destroyed) && !destroyed.equals(card) && destroyed.isAlly(card);
    }).length;

export const mandrake: MinionBlueprint = {
  id: 'mandrake',
  name: 'Mandrake',
  description: dedent /*html*/ `
  I cost ${CONFIG.DISCOUNT_PER_DEATH} less for each allied minion destroyed this game.
  `,
  dynamicDescription(_game, card) {
    return dedent /*html*/ `
  I cost ${CONFIG.DISCOUNT_PER_DEATH} less for each allied minion destroyed this game (${getAlliesDestroyed(card as MinionCard)} so far).
  `;
  },
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mandrake'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_bluetipscorpion_attack_swing',
    dealDamage: 'sfx_f1_windbladecommander_attack_impact',
    takeDamage: 'sfx_neutral_silitharveteran_death',
    death: 'sfx_f6_waterelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 8,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 5,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<MinionCard>('mandrake-discount', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'manaCost',
            interceptor: value =>
              value === null
                ? value
                : Math.max(
                    0,
                    value - CONFIG.DISCOUNT_PER_DEATH * getAlliesDestroyed(card)
                  )
          })
        ]
      })
    );
  },
  async onPlay() {},
  // the discount is in its cost
  aiHints: defaultAIMinion
};
