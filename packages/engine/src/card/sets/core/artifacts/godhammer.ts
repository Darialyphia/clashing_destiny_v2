import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { evaluateEggLaid, getHatchling, layEgg } from '../../../egg-utils';
import { GAME_EVENTS } from '../../../../game/game.events';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { predictCombat } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

// an Egg is laid again as an Egg of the same minion, rather than as an Egg of an Egg
const getReborn = (killed: MinionCard) => getHatchling(killed) ?? killed.blueprint;

const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF,
  evaluateAttackEffect(_game, card, attacker, target, options) {
    const { targetDies, attackerDies } = predictCombat(attacker, target, options);
    if (!targetDies || attackerDies) return 0;
    return evaluateEggLaid(card.player, card.player, getReborn(target), {
      inBase: false
    });
  }
};

export const godhammer: ArtifactBlueprint = {
  id: 'godhammer',
  name: 'Godhammer',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/godhammer'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'godhammer-ability',
      label: 'Empower',
      manaCost: 2,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and "<rt-trigger>On Kill</rt-trigger> Summon an <rt-card>Egg</rt-card> of the destroyed minion here."`,
      boost,
      getModifiers: (game, card, target) => [
        new SimpleAttackBuffModifier('godhammer-atk-buff', game, card, {
          amount: CONFIG.BUFF.atk
        }),
        new OnKillModifier<MinionCard>(game, card, {
          async handler(event) {
            const reborn = getReborn(event.data.card as MinionCard);
            await game.emit(
              GAME_EVENTS.CARD_EFFECT_TRIGGERED,
              new CardEffectTriggeredEvent({
                card,
                message: `Godhammer summons an Egg of ${reborn.name}.`
              })
            );
            const position = target.position?.zone.find(space => space.isEmpty);
            if (!position) return;
            await layEgg(game, card, reborn, { space: position });
          }
        })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
