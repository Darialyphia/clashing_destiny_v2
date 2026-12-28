import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, minionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage, evaluateReady } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2
};

const getMinions = (game: Game, card: AnyCard) =>
  minionTargetRules.getCandidates(game, card, () => true);

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: getMinions,
  evaluate: (game, card, target) => {
    const damage = new SpellDamage(CONFIG.DAMAGE, card);
    const isDestroyed = damage.getFinalAmount(target) >= target.remainingHp;
    return (
      evaluateDamage(game, card.player, target, damage) +
      // readying an enemy that survives is a drawback
      (isDestroyed ? 0 : evaluateReady(game, card.player, target))
    );
  }
};

export const corporealCadence: SpellBlueprint<MinionCard> = {
  id: 'corporeal-cadence',
  name: 'Corporeal Cadence',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to a minion and ready it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/corporeal-cadence'),
  sounds: {
    play: 'sfx_spell_darkfiresacrifice'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_crossslash_x', animation: 'default', tint: '#ff7dff' },
        { type: 'light', color: '#ff00ff', duration: 1840 },
        { sprite: 'fx_tornadoswirl', animation: 'default', tint: '#c80064', flipY: true },
        {
          sprite: 'fx_f4_shadowreflection',
          animation: 'default',
          offset: { x: 0, y: 12.5 },
          reverse: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => getMinions(game, card).length > 0,
  getTargets: (game, card) => {
    const minions = getMinions(game, card);
    return minionTargetRules.getTargets({
      game,
      card,
      min: 1,
      max: 1,
      allowRepeat: false,
      label: 'Select a minion',
      predicate: () => true,
      timeoutFallback: [minions.find(minion => minion.isEnemy(card)) ?? minions[0]],
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    });
  },
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    if (!target.isAlive) return;
    await target.wakeUp();
  },
  aiHints: targetedSpellPersona(targeting)
};
