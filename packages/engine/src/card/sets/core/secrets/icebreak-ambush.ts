import dedent from 'dedent';
import { defineSecretBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  isMinion,
  noTargets
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { ghostWolf } from '../minions/ghost-wolf';
import { secretPersona } from '../../../../ai/secret-personas';
import { evaluateMinionSummoned, getBattlefield } from '../../../../ai/evaluation';
import { secretSpriteFx } from '../../../sprite-fx';

const CONFIG = {
  WOLVES: 2
};

const isHere = (card: AnyCard) => (space: BoardSpace) =>
  space.player.equals(card.player) && space.position.zone === card.location;

export const icebreakAmbush = defineSecretBlueprint({
  id: 'icebreak-ambush',
  name: 'Icebreak Ambush',
  description: dedent /*html*/ `
  When an enemy minion moves to this battlefield, summon ${CONFIG.WOLVES} <rt-card>Ghost Wolf</rt-card> in empty spaces here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('secrets/icebreak-ambush'),
  sounds: {
    play: 'sfx_neutral_dancingblades_death'
  },
  fx: {
    trigger: secretSpriteFx({
      cast: [
        {
          sprite: 'fx_frozen',
          animation: 'default',
          offset: { x: 0, y: -12.5 },
          reverse: true
        },
        { sprite: 'fx_f6_mesmerize', animation: 'default' },
        { type: 'light', color: '#ffffff', duration: 2160 }
      ]
    })
  },
  kind: CARD_KINDS.SECRET,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: () => true,
  getTargets: noTargets,
  async onInit() {},
  trigger: {
    eventName: GAME_EVENTS.CARD_AFTER_MOVE,
    filter(game, card, event) {
      return (
        isMinion(event.data.card) &&
        event.data.card.isEnemy(card) &&
        event.data.to.position.zone === card.location &&
        emptyBoardSpaceTargetRules.canPlay(game, isHere(card))
      );
    }
  },
  async onTrigger(game, card) {
    const result = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      canCancel: false,
      count: CONFIG.WOLVES,
      predicate: isHere(card),
      label: `Select the spaces for the ${ghostWolf.name}`,
      aiHints: {
        shouldPick: () => 1
      }
    });
    if (result.cancelled) return;

    for (const space of result.result.spaces) {
      // summoning the previous one can have filled it
      if (!space.isEmpty) continue;
      const wolf = await card.player.generateCard<MinionCard>(
        ghostWolf.id,
        card.isFoil,
        card.foilEffectId
      );
      await wolf.playImmediatelyAt(space, { shouldExhaust: false });
    }
  },
  // as many Ghost Wolves as there is room for, if an enemy can still move there
  aiHints: secretPersona((game, card, zone) => {
    const room = getBattlefield(card.player, zone).spaces.filter(
      space => space.isEmpty
    ).length;
    const canTrigger = card.player.enemyMinions.some(enemy => enemy.location !== zone);
    return canTrigger
      ? Math.min(room, CONFIG.WOLVES) *
          evaluateMinionSummoned(card.player, card.player, ghostWolf)
      : 0;
  })
});
