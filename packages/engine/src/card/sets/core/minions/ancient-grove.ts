import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { BATTLEFIELD_ZONES, evaluateStatBuff } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { getMinionsAt, statAuraTrait } from '../../../../ai/minion-traits';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DEBUFF: { cmd: -1, atk: 0, hp: 0 }
};

export const ancientGrove: MinionBlueprint = {
  id: 'ancient-grove',
  name: 'Ancient Grove',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>, <rt-keyword>Protector</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> Enemies here are <rt-keyword>Rooted</rt-keyword> and have ${formatStatsBuff(CONFIG.DEBUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ancient-grove'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_f6_ancientgrove_attack_swing',
    dealDamage: 'sfx_f6_ancientgrove_attack_impact',
    takeDamage: 'sfx_f6_ancientgrove_hit',
    death: 'sfx_f6_ancientgrove_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 8,
  manaSupply: 2,
  level: 4,
  exp: 1,
  speed: CARD_SPEED.SLOW,
  factionId: FACTION_IDS.VANAR,
  tags: [],
  atk: 2,
  maxHp: 8,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));
    await card.modifiers.add(new ProtectorModifier<MinionCard>(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('ancient-grove', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              isMinion(candidate) &&
              candidate.isEnemy(card) &&
              candidate.location === card.location,
            getModifiers: () => [
              new RootedModifier(game, card),
              new SimpleStatsBuffModifier('ancient-grove-debuff', game, card, {
                ...CONFIG.DEBUFF,
                name: 'Ancient Grove'
              })
            ]
          }),
          // enemies already here have the debuff: only those that would come here still get it
          new AIEvaluationInterceptorMixin(game, {
            key: 'commandment',
            interceptor: (value, { minion, zone }) =>
              zone === card.location && minion.location !== zone && minion.isEnemy(card)
                ? Math.max(0, value + CONFIG.DEBUFF.cmd)
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, statAuraTrait(CONFIG.DEBUFF, 'enemies'), {
    // it can be played right where the enemies are
    shouldSummonAt: (game, card, space, base) => {
      const battlefield = BATTLEFIELD_ZONES.find(zone => zone === space.position.zone);
      if (!battlefield) return base;
      return getMinionsAt(card.player.opponent, battlefield).reduce(
        (total, enemy) =>
          total + evaluateStatBuff(game, card.player, enemy, CONFIG.DEBUFF),
        base
      );
    }
  })
};
