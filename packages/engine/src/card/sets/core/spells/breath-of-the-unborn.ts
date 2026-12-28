import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import { SpellDamage } from '../../../../utils/damage';
import {
  BATTLEFIELD_ZONES,
  evaluateAoeDamage,
  evaluateHeal,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2
};

const evaluateBreath = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  evaluateAoeDamage(
    game,
    card.player,
    () => new SpellDamage(CONFIG.DAMAGE, card),
    getMinionsAt(card.player.opponent, zone)
  ) +
  getMinionsAt(card.player, zone).reduce(
    (total, ally) => total + evaluateHeal(game, card.player, ally, ally.maxHp),
    0
  );

export const breathOfTheUnborn: SpellBlueprint = {
  id: 'breath-of-the-unborn',
  name: 'Breath of the Unborn',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all enemies at target battlefield, then fully heal your allies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/breath-of-the-unborn'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f4_darkfiresacrifice', animation: 'default', reverse: true },
        { type: 'light', color: '#ff00ff', duration: 2000 }
      ],
      applied: [
        {
          sprite: 'fx_f4_nethersummoning',
          animation: 'default',
          offset: { x: 0, y: 35 }
        }
      ],
      castAt: chosenBattlefield,
      applyTo: (_game, card, { spaces: [space] }) =>
        [card.player.opponent, card.player].flatMap(player =>
          space ? getMinionsAt(player, space.position.zone as BattlefieldZone) : []
        )
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      aiHints: {
        shouldPick: space =>
          evaluateBreath(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;
    const zone = space.position.zone as BattlefieldZone;

    for (const enemy of getMinionsAt(card.player.opponent, zone)) {
      await enemy.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
    for (const ally of getMinionsAt(card.player, zone)) {
      await ally.heal(ally.maxHp);
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateBreath(game, card, zone)))
  )
};
