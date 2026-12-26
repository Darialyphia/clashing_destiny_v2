import type { ArtifactBlueprint } from '../../../card-blueprint';
import { boostAbility } from '../../../artifact-boost-utils';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { boostArtifactPersona, type MinionBoost } from '../../../../ai/artifact-personas';
import { ToughModifier } from '../../../../modifier/modifiers/tough.modifier';

const CONFIG = {
  BUFF: { cmd: 1, atk: 2, hp: 0 }
};

// the damage prevention is not evaluated
const boost: MinionBoost = {
  getStats: () => CONFIG.BUFF
};

export const arclyteRegalia: ArtifactBlueprint = {
  id: 'arclyte-regalia',
  name: 'Arclyte Regalia',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/arclyte-regalia'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    boostAbility({
      id: 'arclyte-regalia-ability',
      label: 'Empower',
      manaCost: 1,
      description: `This turn, give an ally minion ${formatStatsBuff(CONFIG.BUFF)} and <rt-keyword>Tough 1</rt-keyword>`,
      boost,
      getModifiers: (game, card) => [
        new SimpleCommandmentBuffModifier('arclyte-regalia-cmd-buff', game, card, {
          amount: CONFIG.BUFF.cmd
        }),
        new ToughModifier(game, card, { amount: 1 })
      ]
    })
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: boostArtifactPersona(boost)
};
