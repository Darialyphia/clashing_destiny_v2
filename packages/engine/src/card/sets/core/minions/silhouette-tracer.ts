import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { Modifier } from '../../../../modifier/modifier.entity';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, getEnemyInFront } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const TRACE_MODIFIER_ID = 'silhouette-tracer-trace';

export const silhouetteTracer: MinionBlueprint = {
  id: 'silhouette-tracer',
  name: 'Silhouette Tracer',
  description: dedent /*html*/ `
  <rt-trigger>On Engage</rt-trigger> My Influence and Attack become those of the enemy minion in front of me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/silhouette-tracer'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_f3_dunecaster_attack_swing',
    dealDamage: 'sfx_f3_dunecaster_impact',
    takeDamage: 'sfx_f3_dunecaster_hit',
    death: 'sfx_f3_dunecaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront || !isMinion(inFront) || !inFront.isEnemy(card)) return;

          // the values are copied once: later changes to the traced minion don't carry over
          const traced = { atk: inFront.atk, commandment: inFront.commandment };

          await card.modifiers.remove(TRACE_MODIFIER_ID);
          await card.modifiers.add(
            new Modifier<MinionCard>(TRACE_MODIFIER_ID, game, card, {
              name: 'Traced',
              description: `Influence and Attack copied from ${inFront.blueprint.name}.`,
              mixins: [
                new MinionInterceptorModifierMixin(game, {
                  key: 'atk',
                  interceptor: () => traced.atk
                }),
                new MinionInterceptorModifierMixin(game, {
                  key: 'commandment',
                  interceptor: () => traced.commandment
                }),
                new RemoveOnLeaveBoardModifierMixin(game)
              ]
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
      const enemy = getEnemyInFront(card, space);
      if (!enemy) return 0;
      return evaluateStatBuff(game, card.player, card, {
        cmd: enemy.commandment - card.commandment,
        atk: enemy.atk - card.atk
      });
    })
  )
};
