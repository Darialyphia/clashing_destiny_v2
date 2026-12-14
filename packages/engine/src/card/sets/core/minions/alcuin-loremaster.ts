import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import type { SpellCard } from '../../../entities/spell.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const alcuinLoremaster: MinionBlueprint = {
  id: 'alcuin-loremaster',
  name: 'Alcuin Loremaster',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Add a copy of the last spell played this game to your hand. It costs 1 less.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/alcuin-loremaster'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_alcuinloremaster_attack_swing',
    dealDamage: 'sfx_neutral_alcuinloremaster_attack_impact',
    takeDamage: 'sfx_neutral_alcuinloremaster_hit',
    death: 'sfx_neutral_alcuinloremaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          // by either player: a copy of an opponent's spell is Off-faction, Loyalty included
          const lastSpell = game.cardSystem.getLastPlayedCard<SpellCard>(isSpell);
          if (!lastSpell) return;

          const copy = await card.player.generateCard<SpellCard>(
            lastSpell.blueprintId,
            lastSpell.isFoil,
            lastSpell.foilEffectId
          );
          await copy.modifiers.add(
            new SimpleManacostModifier('alcuin-loremaster-discount', game, card, {
              amount: -1
            })
          );
          await copy.addToHand();
        }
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
