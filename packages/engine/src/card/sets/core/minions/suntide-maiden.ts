import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion, formatStatsBuff } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { isDefined } from '@game/shared';
import { FACTION_IDS } from '../../../factions/factions';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { zealTrait, getMinionsAt } from '../../../../ai/minion-traits';
import { evaluateHeal, evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ZEAL: 4,
  HEAL: 2,
  ZEAL_BUFF: { cmd: 1, atk: 0, hp: 0 }
};

export const suntideMaiden: MinionBlueprint = {
  id: 'suntide-maiden',
  name: 'Suntide Maiden',
  description: dedent /*html*/ `
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword>: gain ${formatStatsBuff(CONFIG.ZEAL_BUFF)} and \n<rt-timing>End of Turn</rt-timing>: heal me and my allies here for ${CONFIG.HEAL}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/suntide-maiden'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_neutral_gambitgirl_attack_swing',
    dealDamage: 'sfx_neutral_jaxtruesight_death',
    takeDamage: 'sfx_neutral_luxignis_hit',
    death: 'sfx_neutral_pandora_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('suntide-maiden-zeal', game, card, {
        amount: CONFIG.ZEAL,
        zealedModifiers: [
          new SimpleStatsBuffModifier<MinionCard>(
            'suntide-maiden-zeal-buff',
            game,
            card,
            CONFIG.ZEAL_BUFF
          ),
          new Modifier<MinionCard>('suntide-maiden-end-of-turn-heal', game, card, {
            mixins: [
              new GameEventModifierMixin(game, {
                eventName: GAME_EVENTS.TURN_END,
                async handler() {
                  if (!card.isOnBattlefield) return;
                  const minionsToHeal =
                    card.battlefield?.spaces
                      .map(space => space.card)
                      .filter(isDefined)
                      .filter(isMinion)
                      .filter(minion => minion.isAlly(card)) ?? [];
                  for (const minion of minionsToHeal) {
                    await minion.heal(CONFIG.HEAL);
                  }
                }
              })
            ]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    zealTrait(CONFIG.ZEAL, (game, card, zone) =>
      [
        card,
        ...getMinionsAt(card.player, zone).filter(ally => !ally.equals(card))
      ].reduce(
        (total, ally) => total + evaluateHeal(game, card.player, ally, CONFIG.HEAL),
        evaluateStatBuff(game, card.player, card, CONFIG.ZEAL_BUFF, {
          thisTurnOnly: true
        })
      )
    )
  )
};
