import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BACKSTAB: 1
};

const getReplacementCandidates = (card: AnyCard, maxCost: number, exclude: MinionCard) =>
  card.player.cardManager.hand.filter(
    (candidate): candidate is MinionCard =>
      isMinion(candidate) && !candidate.equals(exclude) && candidate.manaCost < maxCost
  );

const isValidRecallTarget = (card: AnyCard, minion: MinionCard) =>
  minion.isOnBattlefield &&
  getReplacementCandidates(card, minion.manaCost, minion).length > 0;

export const assassinationProtocol: SpellBlueprint<MinionCard> = {
  id: 'assassinationProtocol',
  name: 'Assassination Protocol',
  description: dedent /*html*/ `
  Swap an ally minion at a battlefield with a minion in your hand that costs less. Give it <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/assassination-protocol'),
  sounds: {
    play: 'sfx_spell_innerfocus'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f2_innerfocus',
          animation: 'default',
          offset: { x: 0, y: 25 },
          reverse: true
        },
        { sprite: 'fx_f2_manavortex', animation: 'default', offset: { x: 2.5, y: 25 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleAllyMinionTargetRules.canPlay(game, card, minion =>
      isValidRecallTarget(card, minion)
    ),
  getTargets: (game, card) => {
    const predicate = (minion: MinionCard) => isValidRecallTarget(card, minion);

    return singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion at a battlefield to recall',
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        predicate
      ),
      canCancel: true,
      predicate,
      aiHints: {
        shouldPick: () => 1
      }
    });
  },
  async onInit() {},
  async onPlay(game, card, targets) {
    const recalled = targets.cards[0];
    if (!recalled?.isOnBattlefield) return;

    // capture these before the minion leaves the board: its space is where the
    // replacement goes, and its cost may change once its board modifiers are gone
    const space = recalled.position;
    const maxCost = recalled.manaCost;
    if (!space) return;

    const choices = getReplacementCandidates(card, maxCost, recalled);
    if (choices.length === 0) return;

    await recalled.addToHand();

    const choice = await game.interaction.chooseCards<MinionCard, false>({
      canCancel: false,
      players: {
        [card.player.id]: {
          label: 'Choose a minion to play',
          minChoiceCount: 1,
          maxChoiceCount: 1,
          choices: choices.map(minion => ({
            card: minion,
            aiHints: { shouldPick: () => minion.manaCost }
          })),
          timeoutFallback: [choices[0]]
        }
      }
    });

    const minion = choice.result[card.player.id].cards[0];
    if (!minion || !space.isEmpty) return;

    await minion.playImmediatelyAt(space, { shouldExhaust: false });

    await minion.modifiers.add(
      new BackstabModifier(game, card, {
        amount: CONFIG.BACKSTAB,
        mixins: [new UntilEndOfTurnModifierMixin(game)]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
