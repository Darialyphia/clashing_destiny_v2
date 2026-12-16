import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import { onEngageTrait } from '../../../../ai/minion-traits';
import {
  isThreatenedOnBattlefield,
  evaluateDestroy,
  type BattlefieldZone
} from '../../../../ai/evaluation';

export const fiz: MinionBlueprint = {
  id: 'fiz',
  name: 'Fiz',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger>: I gain "Cannot be attacked" this turn.
  <rt-trigger>On Score</rt-trigger>: Move me to your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/fiz'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_beastsaberspinetiger_attack_swing',
    dealDamage: 'sfx_neutral_beastsaberspinetiger_attack_impact',
    takeDamage: 'sfx_neutral_beastsaberspinetiger_hit',
    death: 'sfx_f6_draugarlord_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          await card.modifiers.add(
            new WhileOnBoardModifier('fiz-protection', game, card, {
              mixins: [
                new MinionInterceptorModifierMixin(game, {
                  key: 'canBeAttacked',
                  interceptor: () => false
                }),
                new UntilEndOfTurnModifierMixin(game)
              ]
            })
          );
        }
      })
    );

    await card.modifiers.add(
      new OnScoreModifier(game, card, {
        async handler() {
          const emptySpaceInBase = card.player.boardSide.base.find(
            space => space.isEmpty
          );
          if (!emptySpaceInBase) return;
          await card.moveToSpace(emptySpaceInBase);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // it cannot be attacked this turn: moving where it would be destroyed is safe
    onEngageTrait((game, card, space) => {
      const isInDanger =
        card.shouldSwitchInitiativeAfterMovingManually &&
        isThreatenedOnBattlefield(card, space.position.zone as BattlefieldZone);
      return isInDanger ? -evaluateDestroy(game, card.player, card) : 0;
    })
  )
};
