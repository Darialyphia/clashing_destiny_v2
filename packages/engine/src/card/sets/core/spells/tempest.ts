import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateAoeDamage, evaluateDamage } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import type { SpellCard } from '../../../entities/spell.entity';
import type { Game } from '../../../..';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 2,
  targets: (game: Game, card: SpellCard) => [
    ...card.player.minions,
    ...card.player.opponent.minions
  ]
};

export const tempest: SpellBlueprint = {
  id: 'tempest',
  name: 'Tempest',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to all minions.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/tempest'),
  sounds: {
    play: 'sfx_spell_heavenstrike'
  },
  fx: {
    play: spriteFx({
      cast: [{ type: 'light', color: '#ffa03c', duration: 1000 }],
      applied: [
        { sprite: 'fx_fireslash', animation: 'default', offset: { x: 0, y: 5 } },
        {
          sprite: 'fx_fireslash',
          animation: 'default',
          offset: { x: 0, y: 50 },
          flipX: true
        },
        { sprite: 'fx_heavenlystrike', animation: 'default', offset: { x: 0, y: 85 } }
      ],
      applyTo: (game, card) => CONFIG.targets(game, card)
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    const targets = CONFIG.targets(game, card);

    for (const target of targets) {
      await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }
  },
  // damages allies too: those count against it
  aiHints: spellPersona((game, card) =>
    evaluateAoeDamage(
      game,
      card.player,
      () => new SpellDamage(CONFIG.DAMAGE, card),
      CONFIG.targets(game, card)
    )
  )
};
