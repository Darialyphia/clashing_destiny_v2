import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  isMinion,
  minionTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { UntilSeparatedModifierMixin } from '../../../../modifier/mixins/until-separated.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { AI_SCORE } from '../../../../ai/ai-score';
import { evaluateExhaustionExposure, evaluateStatBuff } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

const getPartners = (card: AnyCard, minion: MinionCard) =>
  (minion.position?.adjacentCards ?? [])
    .filter(isMinion)
    .filter(partner => partner.canBeTargeted(card));

const getBondable = (game: Game, card: AnyCard) =>
  singleAllyMinionTargetRules.getCandidates(
    game,
    card,
    minion => getPartners(card, minion).length > 0
  );

const evaluateBonded = (game: Game, card: AnyCard, minion: MinionCard) =>
  evaluateStatBuff(game, card.player, minion, CONFIG.BUFF) +
  // Vigilant: exhausting itself does not leave it defenseless anymore
  evaluateExhaustionExposure(game, minion);

// in the base, the bond is lost as soon as one of them leaves to act
const evaluateBond = (game: Game, card: AnyCard, a: MinionCard, b: MinionCard) =>
  a.isOnBattlefield
    ? evaluateBonded(game, card, a) + evaluateBonded(game, card, b)
    : AI_SCORE.PASS;

const evaluateBestBond = (game: Game, card: AnyCard, minion: MinionCard) =>
  Math.max(
    AI_SCORE.PASS,
    ...getPartners(card, minion).map(partner => evaluateBond(game, card, minion, partner))
  );

// two bonds add up, each one lasting as long as its own pair
const bond = async (
  game: Game,
  card: AnyCard,
  minion: MinionCard,
  partner: MinionCard
) => {
  await minion.modifiers.add(
    new SimpleStatsBuffModifier<MinionCard>('divine-bond', game, card, {
      ...CONFIG.BUFF,
      name: 'Divine Bond',
      isUnique: false,
      // SimpleStatsBuffModifier already ends when the minion leaves the board
      mixins: [new UntilSeparatedModifierMixin(game, partner)]
    })
  );
  await minion.modifiers.add(
    new VigilantModifier<MinionCard>(game, card, {
      mixins: [
        new UntilSeparatedModifierMixin(game, partner),
        new RemoveOnLeaveBoardModifierMixin(game)
      ]
    })
  );
};

export const divineBond: SpellBlueprint<MinionCard> = {
  id: 'divine-bond',
  name: 'Divine Bond',
  description: dedent /*html*/ `
  Choose two ally minions. As long as they remain adjacent, they have ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Vigilant</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/divine-bond'),
  sounds: {
    play: 'sfx_spell_divineblood'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_buff', animation: 'default' },
        {
          sprite: 'fx_ringswirl',
          animation: 'default',
          offset: { x: 0, y: 12.5 },
          tint: '#4be1ff'
        },
        { sprite: 'fx_f1_divinebond', animation: 'default', offset: { x: 0, y: 50 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => getBondable(game, card).length > 0,
  getTargets: (game, card) => {
    const [fallback] = getBondable(game, card);

    return minionTargetRules.getTargets({
      game,
      card,
      min: 2,
      max: 2,
      allowRepeat: false,
      label: 'Select two adjacent ally minions',
      timeoutFallback: [fallback, getPartners(card, fallback)[0]],
      canCancel: true,
      predicate: (minion, [first]) =>
        (first ? getPartners(card, first) : getBondable(game, card)).some(candidate =>
          candidate.equals(minion)
        ),
      aiHints: {
        shouldPick: (candidate, _game, _player, ctx) => {
          const minion = candidate as MinionCard;
          const [first] = ctx.selectedCards as MinionCard[];
          return first
            ? evaluateBond(game, card, first, minion)
            : evaluateBestBond(game, card, minion);
        }
      }
    });
  },
  async onInit() {},
  async onPlay(game, card, targets) {
    const [first, second] = targets.cards;
    if (!first || !second) return;

    // they can be separated by a response to the spell
    if (!getPartners(card, first).some(partner => partner.equals(second))) return;

    await bond(game, card, first, second);
    await bond(game, card, second, first);
  },
  aiHints: spellPersona((game, card) =>
    Math.max(
      AI_SCORE.PASS,
      ...getBondable(game, card).map(minion => evaluateBestBond(game, card, minion))
    )
  )
};
