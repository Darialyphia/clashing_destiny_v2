import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { SpawnModifier } from '../../../../modifier/modifiers/spawn.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { miniJax } from './mini-jax';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

export const jaxTruesight: MinionBlueprint = {
  id: 'jax-truesight',
  name: 'Jax Truesight',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Spawn a <rt-card>Mini-Jax</rt-card> in your base.
  <rt-keyword>Spawn</rt-keyword>: <rt-card>Mini-Jax</rt-card>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/jax_truesight'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_jaxtruesight_attack_swing',
    dealDamage: 'sfx_neutral_jaxtruesight_attack_impact',
    takeDamage: 'sfx_neutral_jaxtruesight_hit',
    death: 'sfx_neutral_jaxtruesight_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const space = card.player.boardSide.base.find(space => space.isEmpty);
          const generated = await card.player.generateCard<MinionCard>(
            miniJax.id,
            card.isFoil,
            card.foilEffectId
          );
          if (space) {
            await generated.playImmediatelyAt(space, { shouldExhaust: false });
          }
        }
      })
    );
    await card.modifiers.add(
      new SpawnModifier<MinionCard>(game, card, { blueprint: () => miniJax })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) =>
      evaluateMinionSummoned(card.player, card.player, miniJax)
    )
  )
};
