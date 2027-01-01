import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { transformMinion } from '../../../transform-utils';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateAoeDamage, evaluateTransform } from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { seismicElemental } from '../minions/seismic-elemental';

const CONFIG = {
  DAMAGE: 3
};

// enemies first: an ally Ice Barrier the damage breaks stuns an enemy that is done taking it
const getOtherMinionsHere = (minion: MinionCard) => {
  const zone = minion.battlefield?.zone;
  if (!zone) return [];
  const { player } = minion;
  return [...getMinionsAt(player.opponent, zone), ...getMinionsAt(player, zone)].filter(
    other => !other.equals(minion)
  );
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateTransform(game, card.player, target, seismicElemental) +
    evaluateAoeDamage(
      game,
      card.player,
      () => new SpellDamage(CONFIG.DAMAGE, card),
      getOtherMinionsHere(target)
    )
};

export const aspectOfTheMountain: SpellBlueprint<MinionCard> = {
  id: 'aspect-of-the-mountain',
  name: 'Aspect of the Mountain',
  description: dedent /*html*/ `
  Transform an ally minion into a <rt-card>Seismic Elemental</rt-card>. If it is at a battlefield, deal ${CONFIG.DAMAGE} damage to all other minions there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/aspect-of-the-mountains'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    // it can leave the board in response to the spell
    if (!target?.isOnBoard) return;

    const elemental = await transformMinion(card, target, seismicElemental);
    if (!elemental) return;

    for (const minion of getOtherMinionsHere(elemental)) {
      await minion.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
  },
  aiHints: targetedSpellPersona(targeting)
};
