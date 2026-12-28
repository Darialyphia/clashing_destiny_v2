import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { SecretCard } from '../../../entities/secret.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { secretPersona } from '../../../../ai/secret-personas';
import {
  canStillAct,
  evaluateAoeDamage,
  evaluateStun,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2,
  STUN: 3
};

const getMinionsHere = (card: SecretCard, zone: BattlefieldZone) => [
  ...getMinionsAt(card.player.opponent, zone),
  ...getMinionsAt(card.player, zone)
];

export const avalanche = defineSecretBlueprint({
  id: 'avalanche',
  name: 'Avalanche',
  description: dedent /*html*/ `
  When an enemy minion declares a score at this battlefield, deal ${CONFIG.DAMAGE} damage to all enemy minions here and <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> them.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/avalanche'),
  sounds: {
    play: 'sfx_neutral_crossbones_hit'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_f6_cryogenesis', animation: 'default', offset: { x: 0, y: 200 } }
      ],
      applied: [
        {
          sprite: 'fx_f5_earthsphere_blue',
          animation: 'default',
          offset: { x: 0, y: -40 }
        }
      ],
      applyTo: (_game, card) => getMinionsHere(card, card.location as BattlefieldZone)
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.BEFORE_SCORE,
    filter(game, card, event) {
      return event.data.card.isEnemy(card) && event.data.card.location === card.location;
    }
  },
  async onTrigger(game, card) {
    const minions = getMinionsHere(card as SecretCard, card.location as BattlefieldZone);

    for (const minion of minions) {
      await minion.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
    for (const minion of minions) {
      if (!minion.isAlive) continue;
      await minion.modifiers.add(
        new StunnedModifier(game, card, { amount: CONFIG.STUN })
      );
    }
  },
  // hits every minion there, allies included, once an enemy scores
  aiHints: secretPersona((game, card, zone) => {
    if (!getMinionsAt(card.player.opponent, zone).some(canStillAct)) return 0;

    const makeDamage = () => new SpellDamage(CONFIG.DAMAGE, card);
    const minions = getMinionsHere(card, zone);
    const survivors = minions.filter(
      minion => makeDamage().getFinalAmount(minion) < minion.remainingHp
    );
    return (
      evaluateAoeDamage(game, card.player, makeDamage, minions) +
      survivors.reduce(
        (total, minion) => total + evaluateStun(game, card.player, minion, CONFIG.STUN),
        0
      )
    );
  })
});
