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
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { Game } from '../../../../game/game';
import type { Player } from '../../../../player/player.entity';
import type { PlayerSetManaEvent } from '../../../../player/player.events';
import { FACTION_IDS } from '../../../factions/factions';

const MANA_GAINED = 1;

// mana is set from the hand at the start of each turn, so the bonus is added right after
const gainManaAtStartOfNextTurn = (game: Game, player: Player) => {
  const onSetMana = async (event: PlayerSetManaEvent) => {
    if (!event.data.player.equals(player)) return;
    game.off(GAME_EVENTS.PLAYER_AFTER_SET_MANA, onSetMana);
    await player.manaManager.gain(MANA_GAINED);
  };
  game.on(GAME_EVENTS.PLAYER_AFTER_SET_MANA, onSetMana);
};

export const aethermaster: MinionBlueprint = {
  id: 'aethermaster',
  name: 'Aethermaster',
  description: dedent /*html*/ `
  <rt-location locations="base"></rt-location> <rt-keyword>Channel</rt-keyword>: Gain ${MANA_GAINED} mana at the start of next turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/aethermaster'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_spelljammer_attack_swing',
    dealDamage: 'sfx_spell_lionheartblessing',
    takeDamage: 'sfx_neutral_spelljammer_hit',
    death: 'sfx_neutral_spelljammer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('aethermaster-channel', game, card, {
        handler() {
          gainManaAtStartOfNextTurn(game, card.player);
        },
        mixins: [
          new TogglableModifierMixin(game, () => card.location === CARD_LOCATIONS.BASE)
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
