import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { InstantAttackModifier } from '../../../../modifier/modifiers/instant-attack.modifier';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateExhaust } from '../../../../ai/evaluation';

const CONFIG = {
  BACKSTAB: 2
};

export const godPalmBlackTiger: MinionBlueprint = {
  id: 'god-palm-black-tiger',
  name: 'God Palm Black Tiger',
  description: dedent /*html*/ `
  <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword>, <rt-keyword>Instant Attack</rt-keyword>.
  <rt-trigger>On Kill</rt-trigger> Ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/god-palm-black-tiger'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_f4_engulfingshadow_attack_swing',
    dealDamage: 'sfx_f4_engulfingshadow_hit',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f4_engulfingshadow_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new BackstabModifier(game, card, { amount: CONFIG.BACKSTAB })
    );
    await card.modifiers.add(new InstantAttackModifier(game, card));

    await card.modifiers.add(
      new OnKillModifier(game, card, {
        async handler() {
          await game.inputSystem.schedule(async () => {
            await card.wakeUp();
          });
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // ready again after the attack: it does not lose the threat attacking exhausts away
    onKillTrait((game, card) => -evaluateExhaust(game, card.player, card))
  )
};
