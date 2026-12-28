import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import {
  BATTLEFIELD_ZONES,
  evaluateBurn,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BURN: 2
};

const getEnemiesAt = (card: AnyCard, zone: string) =>
  getMinionsAt(card.player.opponent, zone as BattlefieldZone);

const evaluateCombustion = (card: AnyCard, zone: string) =>
  getEnemiesAt(card, zone).reduce(
    (total, enemy) => total + evaluateBurn(card.player, enemy, CONFIG.BURN),
    0
  );

export const corpseCombustion: SpellBlueprint = {
  id: 'corpseCombustion',
  name: 'Combustion',
  description: dedent /*html*/ `
  Enemies at target battlefield gain <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/corpse-combustion'),
  sounds: {
    play: 'sfx_spell_voidpulse'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f3_cosmicflesh', animation: 'default', offset: { x: 0, y: 90 } }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    battlefieldTargetRules.canPlay(
      game,
      ({ space }) => getEnemiesAt(card, space.position.zone).length > 0
    ),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      predicate: ({ space }) => getEnemiesAt(card, space.position.zone).length > 0,
      canCancel: true,
      aiHints: {
        shouldPick: space => evaluateCombustion(card, space.position.zone)
      }
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    for (const enemy of getEnemiesAt(card, space.position.zone)) {
      await enemy.modifiers.add(new BurnModifier(game, card, { stacks: CONFIG.BURN }));
    }
  },
  aiHints: spellPersona((_game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateCombustion(card, zone)))
  )
};
