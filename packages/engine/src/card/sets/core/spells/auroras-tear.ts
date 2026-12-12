import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  anywhereTargetRules,
  defaultCardArt,
  isArtifact,
  isMinion
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { FACTION_IDS } from '../../../factions/factions';

export const aurorasTear: SpellBlueprint = {
  id: 'aurorasTear',
  name: "Aurora's Tear",
  description: dedent /*html*/ `
  Ally minions get +0/+1/+0 this turn, plus +1/+0/+0 for each ally Artifact in play.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/auroras-tear'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({ game, card, canCancel: true }),
  async onInit() {},
  async onPlay(game, card) {
    // getAllCardsInPlay also returns modifier sources (ex: equipped artifacts),
    // which can belong to the opponent, hence the ally checks
    const cardsInPlay = card.player.boardSide
      .getAllCardsInPlay()
      .filter(c => c.isAlly(card));
    const allies = cardsInPlay.filter(isMinion);
    const artifactCount = new Set(cardsInPlay.filter(isArtifact).map(a => a.id)).size;

    for (const ally of allies) {
      await ally.modifiers.add(
        new SimpleStatsBuffModifier('auroras-tear', game, card, {
          cmd: artifactCount,
          atk: 1,
          hp: 0,
          mixins: [new UntilEndOfTurnModifierMixin(game)]
        })
      );
    }
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
