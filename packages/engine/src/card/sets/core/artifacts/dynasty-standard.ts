import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  battlefieldTargetingRules,
  defaultCardArt,
  isMinion,
  singleAllyMinionTargetRules,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { BattlefieldEffectModifier } from '../../../../modifier/modifiers/battlefield-effect.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona } from '../../../../ai/artifact-personas';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget, type CardTargeting } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 },
  DURABILITY_LOSS: 1
};

// buffs the allies at the chosen battlefield for this turn
const rally: CardTargeting<ArtifactCard, LocationCard> = {
  getCandidates: game => battlefieldTargetingRules.getCandidates(game),
  evaluate: (game, card, location) =>
    card.player.minions
      .filter(ally => ally.location === location.location)
      .reduce(
        (total, ally) =>
          total +
          evaluateStatBuff(game, card.player, ally, CONFIG.BUFF, { thisTurnOnly: true }),
        0
      )
};

export const dynastyStandard: ArtifactBlueprint = {
  id: 'dynasty-standard',
  name: 'Dynasty Standard',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/dynasty-standard'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'dynasty-standard-ability',
      label: 'Rally',
      description: dedent /*html*/ `
      This turn, allies at a battlefield have ${formatStatsBuff(CONFIG.BUFF)}. This loses ${CONFIG.DURABILITY_LOSS} durability.
      `,
      manaCost: 2,
      canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
      shouldExhaust: true,
      getTargets: (game, card) =>
        battlefieldTargetingRules.getTargets({
          game,
          card,
          timeoutFallback: [],
          canCancel: false,
          aiHints: { shouldPick: pickTarget(rally) }
        }),
      async onResolve(game, card, targets) {
        const target = targets.cards[0] as LocationCard;
        if (!target) return;

        // it belongs to the battlefield: it stays there when the Location moves away
        const zone = target.location;
        await target.modifiers.add(
          new BattlefieldEffectModifier('dynasty-standard', game, card, {
            name: 'Dynasty Standard',
            description: `This turn, ${card.player.name}'s minions here have ${formatStatsBuff(CONFIG.BUFF)}.`,
            icon: 'icons/keyword-attack-buff',
            mixins: [
              new UntilEndOfTurnModifierMixin(game),
              new CardAuraModifierMixin(game, card, {
                isElligible(candidate) {
                  // the Location and Secret there are allies too: only minions get the buff
                  return (
                    isMinion(candidate) &&
                    candidate.isAlly(card) &&
                    candidate.location === zone
                  );
                },
                getModifiers() {
                  return [
                    new SimpleStatsBuffModifier('dynasty-standard-buff', game, card, {
                      ...CONFIG.BUFF
                    })
                  ];
                }
              })
            ]
          })
        );

        await card.loseDurability(CONFIG.DURABILITY_LOSS);
      },
      aiHints: targetedAbilityHints(rally)
    }
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: abilityArtifactPersona(rally)
};
