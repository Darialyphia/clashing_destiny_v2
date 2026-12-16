import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { isDefined } from '@game/shared';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onMoveTrait, getMinionsAt } from '../../../../ai/minion-traits';
import { evaluateAoeDamage, type BattlefieldZone } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 2
};

export const flamewreath: MinionBlueprint = {
  id: 'flamewreath',
  name: 'Flamewreath',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword><br/>
  <rt-trigger>On Move</rt-trigger> Deal ${CONFIG.DAMAGE} damage to all enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/flamewreath'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f3_anubis_attack_impact',
    dealDamage: 'sfx_f4_siren_attack_impact',
    takeDamage: 'sfx_f3_anubis_hit',
    death: 'sfx_f3_anubis_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          if (!card.isOnBattlefield) return;

          const enemies = card
            .battlefield!.opponentSpaces.map(space => space.card)
            .filter(isDefined)
            .filter(isMinion);

          for (const enemy of enemies) {
            await enemy?.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait(
      (game, card, space) =>
        evaluateAoeDamage(
          game,
          card.player,
          () => new AbilityDamage(CONFIG.DAMAGE),
          getMinionsAt(card.player.opponent, space.position.zone as BattlefieldZone)
        ),
      { to: 'battlefield' }
    )
  )
};
