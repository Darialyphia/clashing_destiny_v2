import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';

const EFFECT = /*html*/ `<rt-location locations="battlefield"></rt-location> The minion in front of me is <rt-keyword>Rooted</rt-keyword>.`;

export const frostWell: MinionBlueprint = {
  id: 'frost-well',
  name: 'Frost Well',
  description: dedent /*html*/ `
  <rt-keyword>Wall</rt-keyword>, <rt-keyword>Protector</rt-keyword>.
  ${EFFECT}
  `,
  // it can stop being a Wall
  dynamicDescription(_game, card) {
    return isWall(card as MinionCard)
      ? (this.description as string)
      : `<rt-keyword>Protector</rt-keyword>.\n${EFFECT}`;
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/frost-well'),
  sounds: {
    play: 'sfx_spell_icepillar',
    attack: 'sfx_neutral_golembloodshard_attack_swing',
    dealDamage: 'sfx_neutral_golembloodshard_attack_impact',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 1,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new WallModifier(game, card));
    await card.modifiers.add(new ProtectorModifier<MinionCard>(game, card));
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('frost-well', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible: candidate =>
              isMinion(candidate) && !!card.position?.inFront?.card?.equals(candidate),
            getModifiers: () => [new RootedModifier(game, card)]
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
