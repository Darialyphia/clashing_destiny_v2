import type { CardSet } from '.';
import { CARD_SETS } from '../card.enums';
import { tutorialLieutenant } from './tutorial/minions/lieutenant';
import { tutorialWindbladeAdept } from './tutorial/minions/windblade-adept';
import { tutorialSilverguardKnight } from './tutorial/minions/silverguard-knight';
import { tutorialSunstoneTemplar } from './tutorial/minions/sunstone-templar';
import { tutorialTrueStrike } from './tutorial/spells/true-strike';
import { tutorialXaanDeserter } from './tutorial/minions/xaan-deserter';
import { tutorialQuartermaster } from './tutorial/minions/quartermaster';
import { tutorialSunforgeBallista } from './tutorial/minions/sunforge-ballista';
import { tutorialSunforgeColossus } from './tutorial/minions/sunforge-colossus';
import { tutorialAzuriteLion } from './tutorial/minions/azurite-lion';
import { tutorialHolyImmolation } from './tutorial/secrets/holy-immolation';
import { tutorialArclyteRegalia } from './tutorial/artifacts/arclyte-regalia';
import { tutorialArgeonHighmane } from './tutorial/minions/argeon-highmane';
import { tutorialXaanInitiate } from './tutorial/minions/xaan-initiate';
import { tutorialShrineKeeper } from './tutorial/minions/shrine-keeper';
import { tutorialXaanSentry } from './tutorial/minions/xaan-sentry';
import { tutorialExecutioner } from './tutorial/minions/executioner';
import { tutorialKaleosWarden } from './tutorial/minions/kaleos-warden';
import { tutorialVeiledSnare } from './tutorial/secrets/veiled-snare';
import { tutorialKaleosXaan } from './tutorial/minions/kaleos-xaan';
import { tutorialSilverguardOutpost } from './tutorial/destiny/silverguard-outpost';
import { tutorialWindcliffeWatch } from './tutorial/destiny/windcliffe-watch';
import { tutorialMoonlitPass } from './tutorial/destiny/moonlit-pass';
import { tutorialSunforgeArena } from './tutorial/destiny/sunforge-arena';
import { tutorialXaanGardens } from './tutorial/destiny/xaan-gardens';
import { tutorialMistveilMarsh } from './tutorial/destiny/mistveil-marsh';
import { bloodboundInvader } from './tutorial/minions/bloodbound-invader';
import { bloodboundExecutor } from './tutorial/minions/bloodbound-executor';
import { bloodboundShaman } from './tutorial/minions/bloodbound-shaman';
import { tutorialSuntideMaiden } from './tutorial/minions/suntide-maiden';
import { tutorialLionheartBlessing } from './tutorial/spells/lionheart-blessing';
import { tutorialIroncliffeGuardian } from './tutorial/minions/ironcliffe-guardian';
import { tutorialSunbreaker } from './tutorial/minions/sunbreaker';
import { tutorialBloodsunArena } from './tutorial/destiny/bloodsun-arena';

export const tutorialSet: CardSet = {
  id: CARD_SETS.TUTORIAL,
  name: 'Tutorial Set',
  cards: [
    // the player's cards (Lyonar)
    tutorialLieutenant,
    tutorialWindbladeAdept,
    tutorialSilverguardKnight,
    tutorialSunstoneTemplar,
    tutorialTrueStrike,
    tutorialXaanDeserter,
    tutorialQuartermaster,
    tutorialSunforgeBallista,
    tutorialSunforgeColossus,
    tutorialAzuriteLion,
    tutorialHolyImmolation,
    tutorialArclyteRegalia,
    tutorialArgeonHighmane,
    // Kaleos's cards (Songhai)
    tutorialXaanInitiate,
    tutorialShrineKeeper,
    tutorialXaanSentry,
    tutorialExecutioner,
    tutorialKaleosWarden,
    tutorialVeiledSnare,
    tutorialKaleosXaan,
    // Locations
    tutorialSilverguardOutpost,
    tutorialWindcliffeWatch,
    tutorialMoonlitPass,
    tutorialSunforgeArena,
    tutorialXaanGardens,
    tutorialMistveilMarsh,
    // Legacy: still used by the old missions, removed along with them
    bloodboundInvader,
    bloodboundExecutor,
    bloodboundShaman,
    tutorialSuntideMaiden,
    tutorialLionheartBlessing,
    tutorialIroncliffeGuardian,
    tutorialSunbreaker,
    tutorialBloodsunArena
  ]
};
