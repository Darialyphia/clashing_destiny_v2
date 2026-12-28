import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  battlefieldTargetRules,
  defaultCardArt,
  isMinion,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 0, atk: 3, hp: 3 }
};

export const scionsThirdWish: SpellBlueprint = {
  id: 'scionsThirdWish',
  name: "Scion's Third Wish",
  description: dedent /*html*/ `
  Give ally minions at a battlefield ${formatStatsBuff(CONFIG.BUFF)}, and <rt-keyword>Flanking</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/scions-third-wish'),
  sounds: {
    play: 'sfx_spell_scionsfirstwish'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f3_scionsthirdwish',
          animation: 'default',
          offset: { x: 0, y: 45 }
        },
        { type: 'light', color: '#ff9600', duration: 2480 },
        {
          sprite: 'fx_cleanse',
          animation: 'ripples',
          offset: { x: 0, y: -22.5 },
          flipX: true,
          behind: true
        },
        {
          sprite: 'fx_cleanse',
          animation: 'ripples',
          offset: { x: 0, y: -10 },
          behind: true
        }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: game => battlefieldTargetRules.canPlay(game),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      aiHints: { shouldPick: () => 1 },
      label: 'Select a battlefield',
      canCancel: true
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone;
    const allies = card.player.boardSide.allSpaces
      .filter(s => s.position.zone === zone)
      .map(s => s.card)
      .filter((c): c is NonNullable<typeof c> => !!c)
      .filter(isMinion);

    for (const ally of allies) {
      await ally.modifiers.add(
        new SimpleStatsBuffModifier('scions-third-wish', game, card, {
          ...CONFIG.BUFF
        })
      );

      await ally.modifiers.addIfMissing(
        new FlankingModifier(game, card, {
          amount: 1,
          mixins: [new UntilEndOfTurnModifierMixin(game)]
        })
      );
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
