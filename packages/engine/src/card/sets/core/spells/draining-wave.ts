import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDamage, evaluateHeal } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2,
  HEAL: 2
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

// damages the target, then heals the allies facing it
const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const healValue = card.player.minions
      .filter(ally => ally.location === target.location)
      .reduce(
        (total, ally) => total + evaluateHeal(game, card.player, ally, CONFIG.HEAL),
        0
      );
    return (
      evaluateDamage(game, card.player, target, new SpellDamage(CONFIG.DAMAGE, card)) +
      healValue
    );
  }
};

export const drainingWave: SpellBlueprint<MinionCard> = {
  id: 'drainingWave',
  name: 'Draining Wave',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion at a battlefield, then heal all ally minions at that battlefield for ${CONFIG.HEAL}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/draining-wave'),
  sounds: {
    play: 'sfx_neutral_alcuinloremaster_attack_impact'
  },
  fx: {
    play: spriteFx({
      applied: [
        {
          sprite: 'fx_f3_blaststarfire',
          animation: 'default',
          offset: { x: 0, y: 175 },
          rotation: -90
        },
        {
          sprite: 'fx_f3_fountainofyouth',
          animation: 'default',
          offset: { x: 0, y: -12.5 }
        },
        { type: 'light', color: '#7dd7ff', duration: 1250 },
        {
          sprite: 'fx_f1_lionheartblessing',
          animation: 'default',
          offset: { x: 0, y: 50 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, minion => minion.isOnBattlefield),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      predicate: isTarget,
      aiHints: {
        shouldPick: pickTarget(targeting)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    // capture before dealing damage, the target might die
    const allyBattlefield = target.battlefield?.opponentBattlefield;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));

    if (!allyBattlefield) return;
    const allies = allyBattlefield.spaces
      .map(space => space.card)
      .filter((minion): minion is MinionCard => !!minion);

    for (const ally of allies) {
      await ally.heal(CONFIG.HEAL);
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
