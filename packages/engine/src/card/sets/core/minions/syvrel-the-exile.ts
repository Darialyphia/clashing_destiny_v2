import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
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
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateExhaust } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';

const capture: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(
      game,
      card,
      minion => minion.location === CARD_LOCATIONS.BASE
    ),
  evaluate: (game, card, target) => evaluateExhaust(game, card.player, target)
};

export const syvrelTheExile: MinionBlueprint = {
  id: 'syvrel-the-exile',
  name: 'Syvrel the Exile',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> You may move an enemy minion in base in front of me and root it this turn.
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
  atk: 1,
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
          const inFront = card.position?.inFront;
          if (!inFront) return;
          if (!inFront.isEmpty) return;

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
              shouldPick: pickTarget(capture)
            },
            timeoutFallback: []
          });

          if (result.cancelled) return;
          const target = result.result.cards[0];
          await target.moveToSpace(inFront);
          await target.modifiers.add(
            new RootedModifier(game, card, {
              mixins: [new UntilEndOfTurnModifierMixin(game)]
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card, space) => {
      // the captured enemy is moved in front of me: the space must be free
      if (!space.inFront?.isEmpty) return 0;
      return Math.max(0, evaluateBestTarget(game, card, capture));
    })
  )
};
