import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import type { AnyCard } from '../../../entities/card.entity';
import { battlefieldTargetRules, defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { getBattlefield, type BattlefieldZone } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

const makeDecayEffect = (game: Game, card: AnyCard, zone: BattlefieldZone) =>
  new BattlefieldEffectModifier('entropic-decay', game, card, {
    name: 'Entropic Decay',
    description: 'Whenever a minion scores here this turn, destroy it.',
    icon: 'icons/keyword-on-score',
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.AFTER_SCORE,
        filter: event => event.data.battlefield.zone === zone,
        async handler(event) {
          const scorer = event.data.card;
          // another effect of this score may have destroyed it already
          if (!isMinion(scorer) || !scorer.isOnBoard) return;

          await scorer.destroy(card);
        }
      }),
      new UntilEndOfTurnModifierMixin(game)
    ]
  });

export const entropicDecay: SpellBlueprint = {
  id: 'entropicDecay',
  name: 'Entropic Decay',
  description: dedent /*html*/ `
  Give target battlefield "Whenever a minion scores here this turn, destroy it.".
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/entropic-decay'),
  sounds: {
    play: 'sfx_spell_entropicdecay'
  },
  fx: {
    play: spriteFx({
      applied: [
        { sprite: 'f3_fx_entropicdecay', animation: 'default', offset: { x: 0, y: 5 } },
        { type: 'light', color: '#ff9600', duration: 2640 },
        {
          sprite: 'fx_vortexswirl',
          animation: 'default',
          offset: { x: 0, y: 5 },
          tint: '#ffc832',
          reverse: true
        }
      ],
      applyTo: (...args) => [chosenBattlefield(...args)]
    })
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

    const zone = space.position.zone as BattlefieldZone;
    await getBattlefield(card.player, zone).sharedLocationCard?.modifiers.add(
      makeDecayEffect(game, card, zone)
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
