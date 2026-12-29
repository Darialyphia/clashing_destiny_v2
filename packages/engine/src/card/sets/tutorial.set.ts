import type { CardSet } from '.';
import { CARD_SETS } from '../card.enums';
import { tutorialQuartermaster } from './tutorial/minions/quartermaster';
import { tutorialArgeonHighmane } from './tutorial/minions/argeon-highmane';
import { tutorialXaanInitiate } from './tutorial/minions/xaan-initiate';
import { tutorialKaleosXaan } from './tutorial/minions/kaleos-xaan';
import { tutorialSilverguardOutpost } from './tutorial/destiny/silverguard-outpost';
import { tutorialWindcliffeWatch } from './tutorial/destiny/windcliffe-watch';
import { tutorialMoonlitPass } from './tutorial/destiny/moonlit-pass';
import { tutorialSunforgeArena } from './tutorial/destiny/sunforge-arena';
import { tutorialXaanGardens } from './tutorial/destiny/xaan-gardens';
import { tutorialMistveilMarsh } from './tutorial/destiny/mistveil-marsh';
import { tutorialOutpostRecruit } from './tutorial/minions/outpost-recruit';
import { tutorialOutpostLancer } from './tutorial/minions/outpost-lancer';
import { tutorialOutpostStriker } from './tutorial/minions/outpost-striker';
import { tutorialOutpostGuard } from './tutorial/minions/outpost-guard';
import { tutorialOutpostCavalier } from './tutorial/minions/outpost-cavalier';
import { tutorialOutpostCaptain } from './tutorial/minions/outpost-captain';
import { tutorialOutpostChampion } from './tutorial/minions/outpost-champion';
import { tutorialSonghaiDeserter } from './tutorial/minions/songhai-deserter';
import { tutorialXaanBlade } from './tutorial/minions/xaan-blade';
import { tutorialXaanWatcher } from './tutorial/minions/xaan-watcher';
import { tutorialXaanRaider } from './tutorial/minions/xaan-raider';
import { tutorialXaanGuardian } from './tutorial/minions/xaan-guardian';
import { tutorialFocusedStrike } from './tutorial/spells/focused-strike';
import { tutorialHiddenWard } from './tutorial/secrets/hidden-ward';
import { tutorialXaanSnare } from './tutorial/secrets/xaan-snare';
import { tutorialWarBanner } from './tutorial/artifacts/war-banner';

export const tutorialSet: CardSet = {
  id: CARD_SETS.TUTORIAL,
  name: 'Tutorial Set',
  // see docs/tutorial-rework.md
  cards: [
    // the player's cards (Lyonar), with an Off-faction one
    tutorialOutpostRecruit,
    tutorialOutpostLancer,
    tutorialOutpostStriker,
    tutorialOutpostGuard,
    tutorialOutpostCavalier,
    tutorialOutpostCaptain,
    tutorialOutpostChampion,
    tutorialArgeonHighmane,
    tutorialQuartermaster,
    tutorialSonghaiDeserter,
    tutorialFocusedStrike,
    tutorialHiddenWard,
    tutorialWarBanner,
    // Kaleos's cards (Songhai)
    tutorialXaanInitiate,
    tutorialXaanBlade,
    tutorialXaanWatcher,
    tutorialXaanRaider,
    tutorialXaanGuardian,
    tutorialKaleosXaan,
    tutorialXaanSnare,
    // Locations
    tutorialSilverguardOutpost,
    tutorialWindcliffeWatch,
    tutorialMoonlitPass,
    tutorialSunforgeArena,
    tutorialXaanGardens,
    tutorialMistveilMarsh
  ]
};
