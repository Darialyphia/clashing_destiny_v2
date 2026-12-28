import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import { defaultCardArt, noTargets } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateReady, evaluateStatBuff } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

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
  fx: {
    trigger: secretSpriteFx({
      cast: [
        { sprite: 'fx_multislash_intro', animation: 'default', tint: '#ff5555' },
        {
          sprite: 'fx_bladestorm',
          animation: 'default',
          offset: { x: 0, y: 30 },
          tint: '#ffaf3c'
        },
        {
          sprite: 'fx_bladestorm',
          animation: 'default',
          offset: { x: 0, y: -30 },
          tint: '#ffaf3c',
          flipX: true
        }
      ],
      castAt: (_game, _card, event) => event.data.target
    })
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
  // the attacked ally is readied and hits back harder
  aiHints: secretPersona((game, card, zone) =>
    Math.max(
      0,
      ...card.player.minions
        .filter(ally => ally.location === zone)
        .map(
          ally =>
            evaluateReady(game, card.player, ally) +
            evaluateStatBuff(
              game,
              card.player,
              ally,
              { atk: CONFIG.ATTACK_BUFF },
              { thisTurnOnly: true }
            )
        )
    )
  )
});
