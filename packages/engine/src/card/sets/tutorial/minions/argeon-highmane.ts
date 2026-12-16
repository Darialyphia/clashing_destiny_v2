import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';

export const tutorialArgeonHighmane: MinionBlueprint = {
  id: 'tutorial-argeon-highmane',
  name: 'Argeon Highmane',
  // minions enter in the Base, so the rally reaches every other ally rather than one battlefield
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Your other minions have +1/+0/+0 this turn.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/argeon-highmane'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_f1_general_attack_swing',
    dealDamage: 'sfx_f6_draugarlord_attack_impact_',
    takeDamage: 'sfx_f1_general_hit',
    death: 'sfx_f1general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 8,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const allies = card.player.minions.filter(minion => !minion.equals(card));
          for (const ally of allies) {
            await ally.modifiers.add(
              new SimpleStatsBuffModifier('tutorial-argeon-highmane-rally', game, card, {
                cmd: 1,
                atk: 0,
                hp: 0,
                mixins: [new UntilEndOfTurnModifierMixin(game)]
              })
            );
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) =>
      card.player.minions.reduce(
        (total, ally) =>
          total +
          evaluateStatBuff(game, card.player, ally, { cmd: 1 }, { thisTurnOnly: true }),
        0
      )
    )
  )
};
