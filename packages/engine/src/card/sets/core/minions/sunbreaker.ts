import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateCommandmentGain } from '../../../../ai/evaluation';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';

const CONFIG = {
  CLEAVE: 3,
  INFLUENCE_GAINED: 1
};

export const sunbreaker: MinionBlueprint = {
  id: 'sunbreaker',
  name: 'Sunbreaker',
  description: dedent /*html*/ `
  <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>, <rt-keyword>Vigilant</rt-keyword>.
  <rt-trigger>On Kill</rt-trigger> Gain ${CONFIG.INFLUENCE_GAINED} influence on this battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sunbreaker'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f1_sunriser_attack_swing',
    dealDamage: 'sfx_f1_sunriser_attack_impact',
    takeDamage: 'sfx_f1_sunriser_hit_noimpact',
    death: 'sfx_f1_sunriser_death_alt'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 7,
  manaSupply: 2,
  level: 4,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new CleaveModifier(game, card, { amount: CONFIG.CLEAVE }));
    await card.modifiers.add(new VigilantModifier(game, card));
    await card.modifiers.add(
      new OnKillModifier(game, card, {
        async handler() {
          await card.battlefield?.gainScore(CONFIG.INFLUENCE_GAINED);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onKillTrait((game, card, target) => {
      const zone = card.battlefield?.zone;
      if (!zone) return 0;
      // the attacker is exhausted and the target destroyed: neither can score there anymore
      return evaluateCommandmentGain(game, card.player, zone, CONFIG.INFLUENCE_GAINED, {
        excluded: [card, target]
      });
    })
  )
};
