import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDestroy, evaluateManaGained } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  MANA_GAINED: 4
};

// mana left at the end of the turn is lost: only what the rest of the hand can use is worth something
const getUsefulMana = (card: AnyCard) => {
  const handCost = card.player.cardManager.hand
    .filter(other => !other.equals(card))
    .reduce((total, other) => total + other.manaCost, 0);
  // this card is only paid for once its target is selected
  const manaLeft = card.player.mana - card.manaCost;

  return Math.min(CONFIG.MANA_GAINED, Math.max(0, handCost - manaLeft));
};

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDestroy(game, card.player, target) +
    evaluateManaGained(card.player, card.player, getUsefulMana(card))
};

export const darkfireSacrifice: SpellBlueprint<MinionCard> = {
  id: 'darkfire-sacrifice',
  name: 'Darkfire Sacrifice',
  description: dedent /*html*/ `
  Destroy an ally minion to gain ${CONFIG.MANA_GAINED} mana.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/darkfire-sacrifice'),
  sounds: {
    play: 'sfx_spell_darkfiresacrifice'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f2_eightgates_purpleflame',
          animation: 'default',
          offset: { x: -10, y: 70 },
          reverse: true
        },
        { sprite: 'fx_f4_darkfiresacrifice', animation: 'default' }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
  getTargets: (game, card) =>
    singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to destroy',
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.destroy(card);
    await card.player.manaManager.gain(CONFIG.MANA_GAINED);
  },
  aiHints: targetedSpellPersona(targeting)
};
