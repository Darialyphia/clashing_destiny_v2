import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { AnyCard } from '../../../entities/card.entity';
import { takeControl } from '../../../card-actions-utils';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  INFLUENCE_LOST: 2
};

const getFreeAllySpace = (card: AnyCard, minion: MinionCard) => {
  const battlefield = minion.battlefield;
  if (!battlefield) return null;

  return (
    card.player.boardSide.allSpaces.find(
      space => space.position.zone === battlefield.zone && space.isEmpty
    ) ?? null
  );
};

const isValidTarget = (card: AnyCard) => (minion: MinionCard) =>
  minion.isOnBattlefield && !!getFreeAllySpace(card, minion);

export const dominateWill: SpellBlueprint<MinionCard> = {
  id: 'dominateWill',
  name: 'Dominate Will',
  description: dedent /*html*/ `
  Take control of an enemy minion at a battlefield, exhaust it, and place it on your side of the same battlefield. You lose ${CONFIG.INFLUENCE_LOST} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/dominate-will'),
  sounds: {
    play: 'sfx_spell_voidpulse'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'fx_f3_drainmorale', animation: 'default', offset: { x: 0, y: 45 } },
        { type: 'light', color: '#ff647f', duration: 1680 },
        {
          sprite: 'fx_roots',
          animation: 'default',
          offset: { x: 0, y: -7.5 },
          tint: '#00c8ff',
          reverse: true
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
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleEnemyMinionTargetRules.canPlay(game, card, isValidTarget(card)),
  getTargets: (game, card) =>
    singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isValidTarget(card)
      ),
      predicate: isValidTarget(card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    const destination = getFreeAllySpace(card, target);
    if (!destination) return;
    const allyBattlefield = target.battlefield?.opponentBattlefield;

    await takeControl(game, card, target, destination);
    await target.exhaust();
    if (allyBattlefield) {
      await allyBattlefield.loseScore(CONFIG.INFLUENCE_LOST);
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
