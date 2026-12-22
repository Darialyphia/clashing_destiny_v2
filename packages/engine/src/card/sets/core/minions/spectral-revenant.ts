import { defaultAIMinion } from '../../../../ai/hint-personas';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { CardAfterDestroyEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DISCOUNT_PER_DEATH: 1
};

const getAllyDeathsThisTurn = (card: MinionCard) =>
  card.player.eventTracker
    .getEventsThisGameTurnByName(GAME_EVENTS.CARD_AFTER_DESTROY)
    .filter(event => {
      const destroyed = (event.data.event as CardAfterDestroyEvent).data.card;
      return isMinion(destroyed) && destroyed.isAlly(card);
    }).length;

export const spectralRevenant: MinionBlueprint = {
  id: 'spectral-revenant',
  name: 'Spectral Revenant',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>, <rt-keyword>Overwhelm</rt-keyword>.
  This costs ${CONFIG.DISCOUNT_PER_DEATH} less for each ally minion that died this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/spectral_revenant'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f1_ironcliffeguardian_attack_swing',
    dealDamage: 'sfx_f1_ironcliffeguardian_attack_impact',
    takeDamage: 'sfx_f1_ironcliffeguardian_hit',
    death: 'sfx_f1_ironcliffeguardian_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));
    await card.modifiers.add(new OverwhelmModifier(game, card));
    await card.modifiers.add(
      new Modifier<MinionCard>('spectral-revenant-discount', game, card, {
        mixins: [
          new MinionInterceptorModifierMixin(game, {
            key: 'manaCost',
            interceptor: value =>
              value === null
                ? value
                : Math.max(
                    0,
                    value - getAllyDeathsThisTurn(card) * CONFIG.DISCOUNT_PER_DEATH
                  )
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
