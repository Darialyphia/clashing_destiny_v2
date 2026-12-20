import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { isDefined } from '@game/shared';
import type { MinionCard } from '../../../entities/minion.entity';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import {
  BATTLEFIELD_ZONES,
  evaluateRecurringEffect,
  evaluateStatBuff,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  ZEAL: 3,
  BUFF: { cmd: 0, atk: 1, hp: 1 }
};

export const solarius: MinionBlueprint = {
  id: 'solarius',
  name: 'Solarius',
  description: dedent /*html*/ `
  <rt-keyword>Zeal ${CONFIG.ZEAL}</rt-keyword> <rt-trigger>On Score</rt-trigger>: My allies here gain ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/solarius'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_rook_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_spell_sunbloom'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const zeal = new ZealModifier('solarius-zeal', game, card, {
      amount: CONFIG.ZEAL,
      zealedModifiers: []
    });
    await card.modifiers.add(zeal);

    // toggled rather than granted by the Zeal aura: the aura would only grant it while
    // the score that brings Zeal is already resolving, too late to trigger on that score.
    // The toggle is re-checked on the influence change, which comes before the score resolves
    await card.modifiers.add(
      new OnScoreModifier(game, card, {
        mixins: [new TogglableModifierMixin(game, () => zeal.isEnabled)],
        async handler() {
          if (!card.battlefield) return;
          const allies = card.battlefield.spaces
            .map(space => space.card)
            .filter(isDefined)
            .filter(isMinion)
            .filter(minion => !minion.equals(card));

          for (const ally of allies) {
            await ally.modifiers.add(
              new SimpleStatsBuffModifier<MinionCard>(
                'solarius-buff',
                game,
                card,
                CONFIG.BUFF
              )
            );
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // every turn it scores, its allies there grow: where it stands, or the best battlefield from the base
    getAbilityThreat: (game, card, base) => {
      const buffAt = (zone: BattlefieldZone) =>
        getMinionsAt(card.player, zone)
          .filter(ally => !ally.equals(card))
          .reduce(
            (total, ally) =>
              total + evaluateStatBuff(game, card.player, ally, CONFIG.BUFF),
            0
          );
      const zones = card.battlefield ? [card.battlefield.zone] : BATTLEFIELD_ZONES;
      return base + evaluateRecurringEffect(game, Math.max(0, ...zones.map(buffAt)));
    },
    // its own influence counts toward Zeal before the On Score effect resolves
    shouldScore: (game, card, base) => {
      const battlefield = card.battlefield;
      if (!battlefield) return base;
      if (battlefield.commandmentScore + card.commandment < CONFIG.ZEAL) return base;
      const allies = getMinionsAt(card.player, battlefield.zone).filter(
        minion => !minion.equals(card)
      );
      return allies.reduce(
        (total, ally) => total + evaluateStatBuff(game, card.player, ally, CONFIG.BUFF),
        base
      );
    }
  })
};
