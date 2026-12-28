import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateCommandmentGain, evaluateDamage } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 6
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

const makeDamage = (card: AnyCard) => new SpellDamage(CONFIG.DAMAGE, card);

// Overwhelm: the damage left over from destroying the minion is gained as influence there
const getExcess = (card: AnyCard, target: MinionCard) =>
  Math.max(0, makeDamage(card).getFinalAmount(target) - target.remainingHp);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, makeDamage(card)) +
    evaluateCommandmentGain(
      game,
      card.player,
      target.battlefield!.zone,
      getExcess(card, target),
      // there is only excess damage when the target is destroyed
      { excluded: [target] }
    )
};

export const spiralTechnique: SpellBlueprint<MinionCard> = {
  id: 'spiral-technique',
  name: 'Spiral Technique',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion at a battlefield. <rt-keyword>Overwhelm</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/spiral-technique'),
  sounds: {
    play: 'sfx_spell_spiraltechnique'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_fireslash', animation: 'default', offset: { x: 0, y: 5 } },
        {
          sprite: 'fx_fireslash',
          animation: 'default',
          offset: { x: 0, y: 25 },
          flipX: true
        },
        {
          sprite: 'fx_f2_spiraltechnique02',
          animation: 'default',
          offset: { x: 2.5, y: 35 }
        },
        { type: 'light', color: '#ff003c', duration: 2640 },
        {
          sprite: 'fx_f2_eightgates_teallotus',
          animation: 'default',
          offset: { x: 0, y: 42.5 },
          behind: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 7,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    // measured first: a destroyed minion leaves the battlefield, and loses the effects changing the damage it takes
    const battlefield = target.battlefield?.opponentBattlefield;
    const excess = getExcess(card, target);
    await target.takeDamage(card, makeDamage(card));
    if (target.isAlive || excess <= 0) return;

    await battlefield?.gainScore(excess);
  },
  aiHints: targetedSpellPersona(targeting)
};
