import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { FACTION_IDS } from '../../../factions/factions';
import { channelTrait } from '../../../../ai/minion-traits';
import { evaluateDestroy } from '../../../../ai/evaluation';

// the share of an ally's worth gained by bringing it back: it is safe and can engage again, but gives up its position
const RETREAT_VALUE_MODIFIER = 0.2;

const getAlliesToMove = (card: MinionCard) =>
  card.player.minions.filter(minion => minion.isOnBattlefield);

const getRetreatSpace = (minion: MinionCard) =>
  minion.player.boardSide.base.find(space => minion.canMoveTo(space));

export const lodestar: MinionBlueprint = {
  id: 'lodestar',
  name: 'Lodestar',
  description: dedent /*html*/ `
  <rt-location locations="base"></rt-location> <rt-keyword>Channel</rt-keyword>: Move all your minions at a battlefield to your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lodestar'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_f5_unstableleviathan_attack_impact',
    takeDamage: 'sfx_f5_unstableleviathan_hit',
    death: 'sfx_f5_unstableleviathan_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier<MinionCard>('lodestar-channel', game, card, {
        async handler() {
          for (const ally of getAlliesToMove(card)) {
            // the effects of the other ones moving may have moved or destroyed it already
            if (!ally.isOnBattlefield || !ally.canMove) continue;
            const destination = getRetreatSpace(ally);
            if (!destination) continue;
            await ally.moveToSpace(destination);
          }
        },
        mixins: [
          new TogglableModifierMixin(game, () => card.location === CARD_LOCATIONS.BASE)
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    channelTrait(
      (game, card) => {
        const room = card.player.boardSide.base.filter(space => space.isEmpty).length;
        return getAlliesToMove(card)
          .filter(ally => ally.canMove && getRetreatSpace(ally))
          .slice(0, room)
          .reduce(
            (total, ally) =>
              total - evaluateDestroy(game, card.player, ally) * RETREAT_VALUE_MODIFIER,
            0
          );
      },
      { where: 'base' }
    )
  )
};
