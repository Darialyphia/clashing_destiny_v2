import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateManaGained } from '../../../../ai/evaluation';

const CONFIG = {
  MANA_GAINED: 2
};

export const arakiHeadhunter: MinionBlueprint = {
  id: 'araki-headhunter',
  name: 'Araki Headhunter',
  description: dedent /*html*/ `
  <rt-trigger>On Kill</rt-trigger> Gain ${CONFIG.MANA_GAINED} mana.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/araki-headhunter'),
  sounds: {
    play: 'sfx_neutral_fog_attack_swing',
    attack: 'sfx_neutral_arakiheadhunter_attack_swing',
    dealDamage: 'sfx_neutral_arakiheadhunter_impact',
    takeDamage: 'sfx_neutral_arakiheadhunter_hit',
    death: 'sfx_neutral_arakiheadhunter_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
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
      new OnKillModifier(game, card, {
        async handler() {
          await game.emit(
            GAME_EVENTS.CARD_EFFECT_TRIGGERED,
            new CardEffectTriggeredEvent({
              card,
              message: `Araki Headhunter gains ${CONFIG.MANA_GAINED} mana.`
            })
          );

          await card.player.gainMana(CONFIG.MANA_GAINED);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onKillTrait((game, card) =>
      evaluateManaGained(card.player, card.player, CONFIG.MANA_GAINED)
    )
  )
};
