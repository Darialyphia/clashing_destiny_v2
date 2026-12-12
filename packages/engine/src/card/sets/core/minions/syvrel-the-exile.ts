import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';

export const syvrelTheExile: MinionBlueprint = {
  id: 'syvrel-the-exile',
  name: 'Syvrel the Exile',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> You may move an enemy minion in base here and <rt-keyword>Root</rt-keyword> it this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/syvrel-the-exile'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_syvrel_attack_swing',
    dealDamage: 'sfx_neutral_syvrel_attack_impact',
    takeDamage: 'sfx_neutral_syvrel_hit',
    death: 'sfx_neutral_syvrel_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          const destination = card.battlefield!.opponentBattlefield.spaces.find(
            space => space.isEmpty
          );
          if (!destination) return;

          const hasTarget = singleEnemyMinionTargetRules.canPlay(
            game,
            card,
            minion => minion.location === CARD_LOCATIONS.BASE
          );

          if (!hasTarget) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an enemy minion in base',
            predicate: minion => minion.location === CARD_LOCATIONS.BASE,
            canCancel: true,
            aiHints: {
              shouldPick: () => 1
            },
            timeoutFallback: []
          });

          if (result.cancelled) return;
          const target = result.result.cards[0];
          await target.moveToSpace(destination);
          await target.modifiers.add(
            new RootedModifier(game, target, {
              mixins: [new UntilEndOfTurnModifierMixin(game)]
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
