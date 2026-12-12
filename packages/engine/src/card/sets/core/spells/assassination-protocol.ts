import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { StealthModifier } from '../../../../modifier/modifiers/stealth.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const assassinationProtocol: SpellBlueprint<MinionCard> = {
  id: 'assassinationProtocol',
  name: 'Assassination Protocol',
  description: dedent /*html*/ `
  Move an ally with a cost of <rt-mana>3</rt-mana> or less. Give it <rt-keyword>Stealth</rt-keyword> and <rt-keyword>Backstab 1</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/assassination-protocol'),
  sounds: {
    play: 'sfx_spell_innerfocus'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleAllyMinionTargetRules.canPlay(
      game,
      card,
      minion => minion.manaCost <= 3 && minion.canMove
    ),
  getTargets: async (game, card) => {
    const minionToMove = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      predicate: minion => minion.manaCost <= 3 && minion.canMove,
      aiHints: {
        shouldPick: () => 1
      }
    });

    if (minionToMove.cancelled) return { cancelled: true, result: null };

    const destination = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      predicate: space =>
        space.player.equals(card.player) && minionToMove.result.cards[0].canMoveTo(space),
      label: 'Select a space to move the minion to.'
    });

    if (destination.cancelled) return { cancelled: true, result: null };

    return {
      cancelled: false,
      result: {
        cards: minionToMove.result.cards,
        spaces: destination.result.spaces,
        effect: null
      }
    };
  },
  async onInit() {},
  async onPlay(game, card, targets) {
    const target = targets.cards[0];
    if (!target) return;

    const destination = targets.spaces[0];
    if (!destination) return;

    await target.move(destination.position.zone, destination.position.index);

    await target.modifiers.add(
      new StealthModifier(game, card, { mixins: [new UntilEndOfTurnModifierMixin(game)] })
    );
    await target.modifiers.add(
      new BackstabModifier(game, card, {
        amount: 1,
        mixins: [new UntilEndOfTurnModifierMixin(game)]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
