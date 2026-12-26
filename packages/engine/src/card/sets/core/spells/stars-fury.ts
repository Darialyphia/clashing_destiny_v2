import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { isDefined } from '@game/shared';
import { windDervish } from '../minions/wind-dervish';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';

const CONFIG = {
  LOYALTY: 1
};

export const starsFury: SpellBlueprint = {
  id: 'stars-fury',
  name: "Star's Fury",
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  Summon a <rt-card>Wind Dervish</rt-card> in front of each enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/stars-fury'),
  sounds: {
    play: 'sfx_spell_starsfury'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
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
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: CONFIG.LOYALTY }));
  },
  async onPlay(game, card) {
    const enemies = card.player.enemyMinions.filter(m => m.isOnBattlefield);

    const spaces = enemies
      .map(enemy => enemy.position?.inFront)
      .filter(isDefined)
      .filter(space => space.isEmpty);

    for (const space of spaces) {
      const dervish = await card.player.generateCard<MinionCard>(
        windDervish.id,
        card.isFoil,
        card.foilEffectId
      );
      await dervish.playImmediatelyAt(space, { shouldExhaust: false });
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
