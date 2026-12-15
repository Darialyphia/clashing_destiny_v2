import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  ATTACK_BUFF: 2
};

export const counterstrike = defineSecretBlueprint({
  id: 'counterstrike',
  name: 'Counterstrike',
  description: dedent /*html*/ `
  When an enemy minion declares an attack at this battlefield, ready the defender and give it +0/+${CONFIG.ATTACK_BUFF}/+0 this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/counterstrike'),
  sounds: {
    play: 'sfx_neutral_bluetipscorpion_attack_impact'
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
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
        event.data.attacker.isEnemy(card) &&
        event.data.attacker.location === card.location
      );
    }
  },
  async onTrigger(game, card, event) {
    const target = event.data.target;

    await target.wakeUp();
    await target.modifiers.add(
      new SimpleAttackBuffModifier('counterstrike', game, card, {
        amount: CONFIG.ATTACK_BUFF,
        mixins: [new UntilEndOfTurnModifierMixin(game)]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
});
