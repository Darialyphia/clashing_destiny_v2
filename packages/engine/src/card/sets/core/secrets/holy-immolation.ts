import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { isDefined } from '@game/shared';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  HEAL: 3,
  DAMAGE: 3
};

export const holyImmolation = defineSecretBlueprint({
  id: 'holy-immolation',
  name: 'Holy Immolation',
  description: dedent /*html*/ `
  When an exhausted ally minion is attacked, heal all allies here for ${CONFIG.HEAL} and deal ${CONFIG.DAMAGE} damage to enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/holy-immolation'),
  sounds: {
    play: 'sfx_f2_jadeogre_attack_impact'
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
    filter(game, card, event) {
      return (
        event.data.target.isAlly(card) &&
        event.data.target.location === card.location &&
        event.data.target.isExhausted
      );
    }
  },
  async onTrigger(game, card, event) {
    const target = event.data.target;

    const targetsToHeal = [target, ...(target.position?.adjacentCards ?? [])]
      .filter(isDefined)
      .filter(isMinion);

    for (const minion of targetsToHeal) {
      await minion.heal(CONFIG.HEAL);
    }

    const enemiesToDamage = target
      .battlefield!.allSpaces.map(space => space.card)
      .filter(isDefined)
      .filter(isMinion);

    for (const enemy of enemiesToDamage) {
      await enemy.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
});
