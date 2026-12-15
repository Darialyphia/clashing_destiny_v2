import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { RootedModifier } from '../../../../modifier/modifiers/rooted.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const geomancer: MinionBlueprint = {
  id: 'geomancer',
  name: 'Geomancer',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>.
  <rt-trigger>On Engage</rt-trigger> The enemy in front of me is <rt-keyword>Rooted</rt-keyword> and cannot score this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/geomancer'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_mage4winds_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_mage4winds_hit',
    death: 'sfx_f2_mage4winds_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        async handler() {
          const inFront = card.position?.inFront?.card;
          if (!inFront || !isMinion(inFront) || !inFront.isEnemy(card)) return;

          await inFront.modifiers.add(
            new RootedModifier(game, card, {
              mixins: [new UntilEndOfTurnModifierMixin(game)]
            })
          );
          await inFront.modifiers.add(
            new Modifier<MinionCard>('geomancer-cannot-score', game, card, {
              name: 'Grounded',
              description: 'Cannot score this turn.',
              mixins: [
                new MinionInterceptorModifierMixin(game, {
                  key: 'canScore',
                  interceptor: () => false
                }),
                new UntilEndOfTurnModifierMixin(game)
              ]
            })
          );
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
