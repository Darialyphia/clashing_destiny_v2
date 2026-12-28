import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { SpellDamage } from '../../../../utils/damage';
import { AI_SCORE } from '../../../../ai/ai-score';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateCommandmentLoss,
  getBattlefield,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const getInfluence = (card: AnyCard, zone: BattlefieldZone) =>
  getBattlefield(card.player, zone).commandmentScore;

const isTarget =
  (card: AnyCard) =>
  ({ space }: { space: BoardSpace }) =>
    getInfluence(card, space.position.zone as BattlefieldZone) > 0;

const evaluateNova = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const influence = getInfluence(card, zone);
  if (influence <= 0) return AI_SCORE.PASS;
  return (
    evaluateAoeDamage(
      game,
      card.player,
      () => new SpellDamage(influence, card),
      getMinionsAt(card.player.opponent, zone)
    ) + evaluateCommandmentLoss(game, card.player, zone, influence)
  );
};

export const shadowNova: SpellBlueprint = {
  id: 'shadow-nova',
  name: 'Shadow Nova',
  description: dedent /*html*/ `
  Lose all your influence at target battlefield to deal that much damage to all enemies there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/shadow-nova'),
  sounds: {
    play: 'sfx_spell_shadownova'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f4_shadownova', animation: 'default' },
        { type: 'light', color: '#ff00ff', duration: 1760 }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => battlefieldTargetRules.canPlay(game, isTarget(card)),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: isTarget(card),
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateNova(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;
    const zone = space.position.zone as BattlefieldZone;
    const influence = getInfluence(card, zone);
    if (influence <= 0) return;

    await getBattlefield(card.player, zone).loseScore(influence);
    for (const enemy of getMinionsAt(card.player.opponent, zone)) {
      await enemy.takeDamage(card, new SpellDamage(influence, card));
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateNova(game, card, zone)))
  )
};
