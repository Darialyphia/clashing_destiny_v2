import dedent from 'dedent';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onMoveTrait } from '../../../../ai/minion-traits';
import type { Game } from '../../../../game/game';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { Player } from '../../../../player/player.entity';
import { aloneBonusEvaluation, getAloneChange, isAloneAt } from '../../../alone-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const hasUsedDoubleAttack = (card: MinionCard) =>
  !!card.modifiers.get(DoubleAttackModifier)?.hasAttackedThisTurn;

// a second attack: worth about as much as doubling its attack for the turn
const evaluateDoubleAttack = (game: Game, player: Player, card: MinionCard) =>
  evaluateStatBuff(game, player, card, { atk: card.atk }, { thisTurnOnly: true });

export const frosthornRhyno: MinionBlueprint = {
  id: 'frosthorn-rhyno',
  name: 'Frosthorn Rhyno',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While I have no allies here, I have <rt-keyword>Double Attack</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frosthorn-rhyno'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_neutral_grimrock_attack_impact',
    takeDamage: 'sfx_neutral_grimrock_hit',
    death: 'sfx_neutral_grimrock_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('frosthorn-rhyno', game, card, {
        mixins: [
          // an aura on itself: losing it leaves the Double Attack it has from elsewhere
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              candidate.equals(card) &&
              // once it was readied, it keeps it for the turn: otherwise an ally joining it would let it score
              (isAloneAt(card, card.location) || hasUsedDoubleAttack(card)),
            getModifiers: () => [new DoubleAttackModifier(game, card)]
          }),
          aloneBonusEvaluation(game, card, player =>
            evaluateDoubleAttack(game, player, card)
          )
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait(
      (game, card, space) =>
        getAloneChange(card, space.position.zone) *
        evaluateDoubleAttack(game, card.player, card)
    )
  )
};
