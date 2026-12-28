import type { CardSet } from '.';
import { CARD_SETS } from '../card.enums';
import { xenkaiArena } from './core/locations/xenkai-arena';
import { dayOfConquest } from './core/locations/day-of-conquest';
import { dayOfFortitude } from './core/locations/day-of-fortitude';
import { restrainTheBeast } from './core/locations/restrain-the-beast';
import { ashesOfPain } from './core/locations/ashes-of-pain';
import { alcuinLibrary } from './core/locations/alcuin-library';
import { igniteTheSky } from './core/locations/ignite-the-sky';
import { kaleosXaan } from './core/minions/kaleos-xaan';
import { flamewreath } from './core/minions/flamewreath';
import { rythmweaver } from './core/minions/rythmweaver';
import { fourWindsMagi } from './core/minions/four-windw-magi';
import { ghostLightning } from './core/spells/ghost-lightning';
import { gorehorn } from './core/minions/gorehorn';
import { chakriAvatar } from './core/minions/chakri-avatar';
import { flutterCrane } from './core/minions/fluttercrane';
import { mistDragonSeal } from './core/spells/mist-dragon-seal';
import { phoenixFire } from './core/spells/phoenix-fire';
import { innerFocus } from './core/spells/inner-focus';
import { kaidoAssassin } from './core/minions/kaido-assasin';
import { keshraiFanblade } from './core/minions/keshrai-fanblade';
import { tuskBoar } from './core/minions/tusk-boar';
import { assassinationProtocol } from './core/spells/assassination-protocol';
import { eightGates } from './core/spells/eight-gates';
import { firestormMantra } from './core/spells/firestorm-mantra';
import { syvrelTheExile } from './core/minions/syvrel-the-exile';
import { forgottenMarsh } from './core/locations/forgotten-marsh';
import { counterstrike } from './core/secrets/counterstrike';
import { daggerKiri } from './core/minions/dagger-kiri';
import { theAmberPass } from './core/locations/the-amber-pass';
import { obscuringBlow } from './core/secrets/obscuring-blow';
import { cycloneMask } from './core/artifacts/cyclone-mask';
import { bloodrageMask } from './core/artifacts/bloodrage-mask';
import { healingMystic } from './core/minions/healing-mystic';
import { dancingBlades } from './core/minions/dancing-blades';
import { silverGuardKnight } from './core/minions/silverguard-knight';
import { windbladeAdept } from './core/minions/windblade-adept';
import { azuriteLion } from './core/minions/azurite-lion';
import { ironcliffeGuardian } from './core/minions/ironcliffe-guardian';
import { primusFist } from './core/minions/primus-fist';
import { primusShieldmaster } from './core/minions/primus-shieldmaster';
import { martyrdom } from './core/spells/martyrdom';
import { trueStrike } from './core/spells/true-strike';
import { tempest } from './core/spells/tempest';
import { sunlionPriest } from './core/minions/sun-lion-priest';
import { suntideMaiden } from './core/minions/suntide-maiden';
import { warJudicator } from './core/minions/war-judicator';
import { manaVortex } from './core/spells/mana-vortex';
import { backstep } from './core/spells/backstep';
import { juxtaposition } from './core/spells/juxtaposition';
import { argeonHighmane } from './core/minions/argeon-highmane';
import { solarius } from './core/minions/solarius';
import { augury } from './core/spells/augury';
import { aegisBarrier } from './core/spells/aegis-barrier';
import { sunbreaker } from './core/minions/sunbreaker';
import { scintilla } from './core/minions/scintilla';
import { fiz } from './core/minions/fiz';
import { skyBurial } from './core/spells/sky-burial';
import { songweaver } from './core/minions/songweaver';
import { lastStand } from './core/secrets/last-stand';
import { holyImmolation } from './core/secrets/holy-immolation';
import { arclyteRegalia } from './core/artifacts/arclyte-regalia';
import { mistWalking } from './core/spells/mist-walking';
import { dynastyStandard } from './core/artifacts/dynasty-standard';
import { decimate } from './core/spells/decimate';
import { steadfastVigil } from './core/spells/steadfast-vigil';
import { circleOfLife } from './core/spells/circle-of-life';
import { lionheartBlessing } from './core/spells/lionheart-blessing';
import { crimsonStalker } from './core/minions/crimson-stalker';
import { unseven } from './core/minions/unseven';
import { windDervish } from './core/minions/wind-dervish';
import { etherealObelysk } from './core/minions/ethereal-obelysk';
import { duneCaster } from './core/minions/dune-caster';
import { aymaraHealer } from './core/minions/aymara-healer';
import { fireblazeObelysk } from './core/minions/fireblaze-obelysk';
import { pyromancer } from './core/minions/pyromancer';
import { zirixStarstrider } from './core/minions/zirix-starstrider';
import { incinera } from './core/minions/incinera';
import { soulArbiter } from './core/minions/soul-arbiter';
import { timeMaelstrom } from './core/spells/time-maelstrom';
import { blindscorch } from './core/spells/blindscorch';
import { corpseCombustion } from './core/spells/corpse-combustion';
import { starsFury } from './core/spells/stars-fury';
import { windstormObelysk } from './core/minions/windstorm-obelysk';
import { zephyr } from './core/minions/zephyr';
import { chronomancer } from './core/minions/chronomancer';
import { redSynja } from './core/minions/red-synja';
import { swornDefender } from './core/minions/sworn-defender';
import { paddo } from './core/minions/paddo';
import { saphireSeer } from './core/minions/saphire-seer';
import { portalGuardian } from './core/minions/portal-guardian';
import { wither } from './core/spells/wither';
import { agenorsPass } from './core/locations/agenors-pass';
import { whistlingWoods } from './core/locations/whistling-woods';
import { windcliffeStronghold } from './core/locations/windcliffe-stronghold';
import { xaanUndercity } from './core/locations/xaan-undercity';
import { rashasTomb } from './core/locations/rashas-tomb';
import { theOstracon } from './core/locations/the-ostracon';
import { theLostRuins } from './core/locations/the-lost-ruins';
import { crystalCaverns } from './core/locations/crystal-caverns';
import { obsidianWoods } from './core/locations/obsidian-woods';
import { celandineEmbassy } from './core/locations/celandine-embassy';
import { tidewornHarbor } from './core/locations/tideworn-harbor';
import { vanguardSummit } from './core/locations/vanguard-summit';
import { fieldOfBrokenBlades } from './core/locations/field-of-broken-blades';
import { aymaraOasis } from './core/locations/aymara-oasis';
import { theSolitarySpire } from './core/locations/the-solitary-spire';
import { shrineOfTheFallen } from './core/locations/shrine-of-the-fallen';
import { quicksand } from './core/secrets/quicksand';
import { emberCenser } from './core/artifacts/ember-censer';
import { staffOfYkir } from './core/artifacts/staff-of-ykir';
import { lostInTheDesert } from './core/secrets/lost-in-the-desert';
import { cinderIfrit } from './core/minions/cinder-ifrit';
import { dominionObelysk } from './core/minions/dominion-obelysk';
import { borrowedTime } from './core/spells/borrowed-time';
import { arclyteSentinel } from './core/minions/arclyte-sentinel';
import { grandmasterZir } from './core/minions/grandmaster-zir';
import { peacekeeper } from './core/minions/peacekeeper';
import { sunriser } from './core/minions/sunriser';
import { windcliffeAlarmist } from './core/minions/windcliffe-alarmist';
import { eternityPainter } from './core/minions/eternity-painter';
import { calligrapher } from './core/minions/calligrapher';
import { geomancer } from './core/minions/geomancer';
import { godPalmBlackTiger } from './core/minions/god-palm-black-tiger';
import { heartseeker } from './core/minions/heartseeker';
import { starfireScarab } from './core/minions/starfire-scarab';
import { cursedDervish } from './core/minions/cursed-dervish';
import { fateWatcher } from './core/minions/fate-watcher';
import { grapnelParadigm } from './core/minions/grapnel-paradigm';
import { pantheran } from './core/minions/pantheran';
import { drainingWave } from './core/spells/draining-wave';
import { enthrall } from './core/spells/enthrall';
import { onyxBearSeal } from './core/spells/onyx-bear-seal';
import { panddo } from './core/minions/panddo';
import { aurorasTear } from './core/spells/auroras-tear';
import { dominateWill } from './core/spells/dominate-will';
import { entropicDecay } from './core/spells/entropic-decay';
import { scionsFirstWish } from './core/spells/scions-first-wish';
import { scionsSecondWish } from './core/spells/scions-second-wish';
import { scionsThirdWish } from './core/spells/scions-third-wish';
import { jaxTruesight } from './core/minions/jax-truesight';
import { jaxi } from './core/minions/jaxi';
import { miniJax } from './core/minions/mini-jax';
import { saberspineTiger } from './core/minions/saberspine-tiger';
import { wingsOfParadise } from './core/minions/wings-of-paradise';
import { manaForger } from './core/minions/mana-forger';
import { swordOfAkrane } from './core/minions/sword-of-akrane';
import { thunderhorn } from './core/minions/thunderhorn';
import { mirkbloodDevourer } from './core/minions/mirkblood-devourer';
import { trinityWing } from './core/minions/trinity-wing';
import { zuraelTheLifegiver } from './core/minions/zurael-the-lifegiver';
import { purgatos } from './core/minions/purgatos';
import { eonboundRecruit } from './core/minions/eonbound-recruit';
import { lanternFox } from './core/minions/lantern-fox';
import { arakiHeadhunter } from './core/minions/araki-headhunter';
import { maw } from './core/minions/maw';
import { sunSeer } from './core/minions/sun-seer';
import { cryptographer } from './core/minions/cryptographer';
import { ghostLynx } from './core/minions/ghost-lynx';
import { silhouetteTracer } from './core/minions/silhouette-tracer';
import { alcuinLoremaster } from './core/minions/alcuin-loremaster';
import { archonSpellbinder } from './core/minions/archon-spellbinder';
import { arrowWhistler } from './core/minions/arrow-whistler';
import { dreamgazer } from './core/minions/dreamgazer';
import { dustwailer } from './core/minions/dustwailer';
import { moebius } from './core/minions/moebius';
import { riftWalker } from './core/minions/rift-walker';
import { aethermaster } from './core/minions/aethermaster';
import { dioltas } from './core/minions/dioltas';
import { frostboneNaga } from './core/minions/frostbone-naga';
import { wraithling } from './core/minions/wraithling';
import { gloomchaser } from './core/minions/gloomchaser';
import { shadowWatcher } from './core/minions/shadow-watcher';
import { nightsorrowAssassin } from './core/minions/nightsorrow-assassin';
import { shadowDancer } from './core/minions/shadow-dancer';
import { bloodmoonPriestess } from './core/minions/bloodmoon-priestess';
import { blackSolus } from './core/minions/black-solus';
import { arcaneDevourer } from './core/minions/arcane-devourer';
import { nocturne } from './core/minions/nocturne';
import { reaperOfTheNineMoons } from './core/minions/reaper-of-the-nine-moons';
import { spectralRevenant } from './core/minions/spectral-revenant';
import { furiosa } from './core/minions/furiosa';
import { lilitheBlightchaser } from './core/minions/lilithe-blightchaser';
import { abyssalCrawler } from './core/minions/abyssal-crawler';
import { boneCrusher } from './core/minions/bone-crusher';
import { skullProphet } from './core/minions/skull-prophet';
import { gibbet } from './core/minions/gibbet';
import { klaxon } from './core/minions/klaxon';
import { nightshroud } from './core/minions/nightshroud';
import { bloodSiren } from './core/minions/blood-siren';
import { wraithlingSwarm } from './core/spells/wraithling-swarm';
import { voidPulse } from './core/spells/void-pulse';
import { soulshatterPact } from './core/spells/soulshatter-pact';
import { ritualBanishing } from './core/spells/ritual-banishing';
import { riteOfTheUndervault } from './core/spells/rite-of-the-undervault';
import { darkSeed } from './core/spells/dark-seed';
import { darkfireSacrifice } from './core/spells/darkfire-sacrifice';
import { darkTransformation } from './core/spells/dark-transformation';
import { daemonicLure } from './core/spells/daemonic-lure';
import { consumingRebirth } from './core/spells/consuming-rebirth';
import { breathOfTheUnborn } from './core/spells/breath-of-the-unborn';
import { graspOfAgony } from './core/spells/grasp-of-agony';
import { dawnsEye } from './core/artifacts/dawns-eye';
import { hexblade } from './core/artifacts/hexblade';
import { ornateHiogi } from './core/artifacts/ornate-hiogi';
import { astralPhasing } from './core/secrets/astral-phasing';
import { cobraStrike } from './core/secrets/cobra-strike';
import { prismBarrier } from './core/secrets/prism-barrier';
import { hornOfTheForsaken } from './core/artifacts/horn-of-the-forsaken';
import { spectralBlade } from './core/artifacts/spectral-blade';
import { soulGrimoire } from './core/artifacts/soul-grimoire';
import { betrayal } from './core/secrets/betrayal';
import { chokingTendrils } from './core/secrets/choking-tendrils';
import { punish } from './core/secrets/punish';
import { manaBurn } from './core/secrets/mana-burn';
import { mindSteal } from './core/secrets/mind-steal';
import { predation } from './core/secrets/predation';
import { egg } from './core/minions/egg';
import { phalanxar } from './core/minions/phalanxar';
import { veteranSilithar } from './core/minions/veteran-silithar';
import { youngSilithar } from './core/minions/young-silithar';
import { makantorWarbeast } from './core/minions/makantor-warbeast';
import { silitharElder } from './core/minions/silithar-elder';
import { omniseer } from './core/minions/omniseer';
import { spiritHarvester } from './core/minions/spirit-harvester';
import { vindicator } from './core/minions/vindicator';
import { vaathTheImmortal } from './core/minions/vaath-the-immortal';
import { catalystQuillbeast } from './core/minions/catalyst-quillbeast';
import { elucidator } from './core/minions/elucidator';
import { grimrock } from './core/minions/grimrock';
import { molokiHuntress } from './core/minions/moloki-huntress';
import { oropsisaur } from './core/minions/oropsisaur';
import { mandrake } from './core/minions/mandrake';
import { earthWalker } from './core/minions/earth-walker';
import { kujata } from './core/minions/kujata';
import { lavalasher } from './core/minions/lavalasher';
import { unstableLeviathan } from './core/minions/unstable-leviathan';
import { mirageDancer } from './core/minions/mirage-dancer';
import { kitsuneDuelist } from './core/minions/kitsune-duelist';
import { dawnbellWarden } from './core/minions/dawnbell-warden';
import { tremor } from './core/spells/tremor';
import { razorskin } from './core/spells/razorskin';
import { plasmaStorm } from './core/spells/plasma-storm';
import { overload } from './core/spells/overload';
import { naturalSelection } from './core/spells/natural-selection';
import { kineticEquilibrium } from './core/spells/kinetic-equilibrium';
import { amplification } from './core/spells/amplification';
import { chrysalisBurst } from './core/spells/chrysalis-burst';
import { dampeningWave } from './core/spells/dampening-wave';
import { eggMorph } from './core/spells/egg-morph';
import { flashReincarnation } from './core/spells/flash-reincarnation';
import { bloodrage } from './core/spells/bloodrage';
import { diretideFrenzy } from './core/spells/diretide-frenzy';
import { earthSphere } from './core/spells/earth-sphere';
import { entropicGaze } from './core/spells/entropic-gaze';
import { vaathsBrutality } from './core/spells/vaaths-brutality';
import { homeostaticRebuke } from './core/spells/homeostatic-rebuke';
import { bellow } from './core/spells/bellow';
import { skywing } from './core/minions/skywing';
import { lodestar } from './core/minions/lodestar';
import { adamantineClaws } from './core/artifacts/adamantine-claws';
import { godhammer } from './core/artifacts/godhammer';
import { rageReactor } from './core/artifacts/rage-reactor';
import { crimsonCoil } from './core/spells/crimson-coil';
import { twilightReiki } from './core/spells/twilight-reiki';
import { gotatsu } from './core/spells/gotatsu';
import { joseki } from './core/spells/joseki';
import { substitution } from './core/spells/substitution';
import { spiralTechnique } from './core/spells/spiral-technique';
import { magnetize } from './core/spells/magnetize';
import { sunstrike } from './core/spells/sunstrike';
import { trinityOath } from './core/spells/trinity-oath';
import { lastingJudgment } from './core/spells/lasting-judgment';
import { divineBond } from './core/spells/divine-bond';
import { beamShock } from './core/spells/beam-shock';
import { accumulonimbus } from './core/spells/accumulonimbus';
import { burdenOfKnowledge } from './core/spells/burden-of-knowledge';
import { divineSpark } from './core/spells/divine-spark';
import { equalityConstraint } from './core/spells/equality-constraint';
import { innerOasis } from './core/spells/inner-oasis';
import { rashasCurse } from './core/spells/rashas-curse';
import { shadowBlossom } from './core/spells/shadow-blossom';
import { corporealCadence } from './core/spells/corporeal-cadence';
import { deathfireCrescendo } from './core/spells/deathfire-crescendo';
import { netherSummoning } from './core/spells/nether-summoning';
import { shadowNova } from './core/spells/shadow-nova';
import { voidSteal } from './core/spells/void-steal';
import { iceBarrier } from './core/minions/ice-barrier';
import { frigidSpines } from './core/minions/frigid-spines';
import { frostWell } from './core/minions/frost-well';
import { bonechillBarrier } from './core/spells/bonechill-barrier';
import { blazingSpines } from './core/spells/blazing-spines';
import { gravityWell } from './core/spells/gravity-well';
import { circulus } from './core/minions/circulus';
import { ghostWolf } from './core/minions/ghost-wolf';
import { fenrirWarmaster } from './core/minions/fenrir-warmaster';
import { freeblade } from './core/minions/freeblade';
import { faieBloodwing } from './core/minions/faie-bloodwing';
import { hearthSister } from './core/minions/hearth-sister';
import { sleetDasher } from './core/minions/sleet-dasher';
import { snowChaser } from './core/minions/snow-chaser';
import { iceElemental } from './core/minions/ice-elemental';
import { winterMaerid } from './core/minions/winter-maerid';
import { crystalCloaker } from './core/minions/crystal-cloaker';
import { wolfRaven } from './core/minions/wolf-raven';
import { cloudCaller } from './core/minions/cloud-caller';
import { frosthornRhyno } from './core/minions/frosthorn-rhyno';
import { frostiva } from './core/minions/frostiva';
import { voiceOfTheWind } from './core/minions/voice-of-the-wind';
import { ancientGrove } from './core/minions/ancient-grove';
import { draugarLord } from './core/minions/draugar-lord';
import { ghostSeraphim } from './core/minions/ghost-seraphim';
import { huldra } from './core/minions/huldra';
import { chromaticCold } from './core/spells/chromatic-cold';
import { flashFreeze } from './core/spells/flash-freeze';
import { frigidCorona } from './core/spells/frigid-corona';
import { frostfire } from './core/spells/frostfire';
import { hailstonePrison } from './core/spells/hailstone-prison';
import { iceBlock } from './core/spells/ice-block';
import { blindingSnowstorm } from './core/spells/blinding-snowstorm';
import { boundlessCourage } from './core/spells/boundless-courage';
import { wintersWake } from './core/spells/winters-wake';
import { ravager } from './core/minions/ravager';
import { whiteWyvern } from './core/minions/white-wyvern';
import { seismicElemental } from './core/minions/seismic-elemental';
import { aspectOfTheFox } from './core/spells/aspect-of-the-fox';
import { aspectOfTheDrake } from './core/spells/aspect-of-the-drake';
import { aspectOfTheMountain } from './core/spells/aspect-of-the-mountain';
import { markOfSolitude } from './core/spells/mark-of-solitude';
import { iceSculpture } from './core/spells/ice-sculpture';
import { spiritOfTheWild } from './core/spells/spirit-of-the-wild';
import { bur } from './core/minions/bur';
import { theDredger } from './core/artifacts/the-dredger';
import { coldbiter } from './core/artifacts/coldbiter';
import { snowpiercer } from './core/artifacts/snowpiercer';
import { avalanche } from './core/secrets/avalanche';
import { icebreakAmbush } from './core/secrets/icebreak-ambush';
import { polarity } from './core/secrets/polarity';
import { bastion } from './core/minions/bastion';
import { loreweaver } from './core/minions/loreweaver';
import { theScientist } from './core/minions/the-scientist';
import { whiteWidow } from './core/minions/white-widow';
import { windrunner } from './core/minions/windrunner';
import { owlbeastSage } from './core/minions/owlbeast-sage';
import { celebrant } from './core/minions/celebrant';
import { ion } from './core/minions/ion';
import { astralCrusader } from './core/minions/astral-crusader';

export const coreSet: CardSet = {
  id: CARD_SETS.CORE,
  name: 'Core Set',
  cards: [
    xenkaiArena,
    dayOfConquest,
    dayOfFortitude,
    restrainTheBeast,
    ashesOfPain,
    alcuinLibrary,
    igniteTheSky,
    kaleosXaan,
    flamewreath,
    rythmweaver,
    fourWindsMagi,
    ghostLightning,
    gorehorn,
    chakriAvatar,
    flutterCrane,
    mistDragonSeal,
    phoenixFire,
    innerFocus,
    kaidoAssassin,
    keshraiFanblade,
    tuskBoar,
    assassinationProtocol,
    eightGates,
    firestormMantra,
    syvrelTheExile,
    forgottenMarsh,
    counterstrike,
    daggerKiri,
    theAmberPass,
    obscuringBlow,
    cycloneMask,
    bloodrageMask,
    healingMystic,
    dancingBlades,
    silverGuardKnight,
    windbladeAdept,
    azuriteLion,
    ironcliffeGuardian,
    primusFist,
    primusShieldmaster,
    martyrdom,
    trueStrike,
    tempest,
    sunlionPriest,
    suntideMaiden,
    warJudicator,
    manaVortex,
    backstep,
    juxtaposition,
    argeonHighmane,
    solarius,
    augury,
    aegisBarrier,
    sunbreaker,
    scintilla,
    fiz,
    skyBurial,
    songweaver,
    lastStand,
    holyImmolation,
    arclyteRegalia,
    mistWalking,
    dynastyStandard,
    decimate,
    steadfastVigil,
    circleOfLife,
    lionheartBlessing,
    crimsonStalker,
    unseven,
    windDervish,
    etherealObelysk,
    duneCaster,
    aymaraHealer,
    fireblazeObelysk,
    pyromancer,
    zirixStarstrider,
    incinera,
    soulArbiter,
    timeMaelstrom,
    blindscorch,
    corpseCombustion,
    starsFury,
    windstormObelysk,
    zephyr,
    chronomancer,
    redSynja,
    swornDefender,
    paddo,
    saphireSeer,
    portalGuardian,
    wither,
    agenorsPass,
    whistlingWoods,
    windcliffeStronghold,
    xaanUndercity,
    rashasTomb,
    theOstracon,
    theLostRuins,
    crystalCaverns,
    obsidianWoods,
    celandineEmbassy,
    tidewornHarbor,
    vanguardSummit,
    fieldOfBrokenBlades,
    aymaraOasis,
    theSolitarySpire,
    shrineOfTheFallen,
    quicksand,
    emberCenser,
    staffOfYkir,
    lostInTheDesert,
    cinderIfrit,
    dominionObelysk,
    borrowedTime,
    arclyteSentinel,
    grandmasterZir,
    peacekeeper,
    sunriser,
    windcliffeAlarmist,
    eternityPainter,
    calligrapher,
    geomancer,
    godPalmBlackTiger,
    heartseeker,
    starfireScarab,
    cursedDervish,
    fateWatcher,
    grapnelParadigm,
    pantheran,
    drainingWave,
    enthrall,
    onyxBearSeal,
    panddo,
    aurorasTear,
    dominateWill,
    entropicDecay,
    scionsFirstWish,
    scionsSecondWish,
    scionsThirdWish,
    jaxTruesight,
    jaxi,
    miniJax,
    saberspineTiger,
    wingsOfParadise,
    manaForger,
    swordOfAkrane,
    thunderhorn,
    mirkbloodDevourer,
    trinityWing,
    zuraelTheLifegiver,
    purgatos,
    eonboundRecruit,
    lanternFox,
    arakiHeadhunter,
    maw,
    sunSeer,
    cryptographer,
    ghostLynx,
    silhouetteTracer,
    alcuinLoremaster,
    archonSpellbinder,
    arrowWhistler,
    dreamgazer,
    dustwailer,
    moebius,
    riftWalker,
    aethermaster,
    dioltas,
    frostboneNaga,
    wraithling,
    gloomchaser,
    shadowWatcher,
    nightsorrowAssassin,
    shadowDancer,
    bloodmoonPriestess,
    blackSolus,
    arcaneDevourer,
    nocturne,
    reaperOfTheNineMoons,
    spectralRevenant,
    furiosa,
    lilitheBlightchaser,
    abyssalCrawler,
    boneCrusher,
    skullProphet,
    gibbet,
    klaxon,
    nightshroud,
    bloodSiren,
    wraithlingSwarm,
    voidPulse,
    soulshatterPact,
    ritualBanishing,
    riteOfTheUndervault,
    darkSeed,
    darkfireSacrifice,
    darkTransformation,
    daemonicLure,
    consumingRebirth,
    breathOfTheUnborn,
    graspOfAgony,
    dawnsEye,
    hexblade,
    ornateHiogi,
    astralPhasing,
    cobraStrike,
    prismBarrier,
    hornOfTheForsaken,
    spectralBlade,
    soulGrimoire,
    betrayal,
    chokingTendrils,
    punish,
    manaBurn,
    mindSteal,
    predation,
    egg,
    phalanxar,
    veteranSilithar,
    youngSilithar,
    makantorWarbeast,
    silitharElder,
    omniseer,
    spiritHarvester,
    vindicator,
    vaathTheImmortal,
    catalystQuillbeast,
    elucidator,
    grimrock,
    molokiHuntress,
    oropsisaur,
    mandrake,
    earthWalker,
    kujata,
    lavalasher,
    unstableLeviathan,
    mirageDancer,
    kitsuneDuelist,
    dawnbellWarden,
    tremor,
    razorskin,
    plasmaStorm,
    overload,
    naturalSelection,
    kineticEquilibrium,
    amplification,
    chrysalisBurst,
    dampeningWave,
    eggMorph,
    flashReincarnation,
    bloodrage,
    diretideFrenzy,
    earthSphere,
    entropicGaze,
    vaathsBrutality,
    homeostaticRebuke,
    bellow,
    skywing,
    lodestar,
    adamantineClaws,
    godhammer,
    rageReactor,
    crimsonCoil,
    beamShock,
    divineBond,
    gotatsu,
    joseki,
    lastingJudgment,
    magnetize,
    spiralTechnique,
    substitution,
    sunstrike,
    trinityOath,
    twilightReiki,
    accumulonimbus,
    burdenOfKnowledge,
    divineSpark,
    equalityConstraint,
    innerOasis,
    rashasCurse,
    shadowBlossom,
    corporealCadence,
    deathfireCrescendo,
    netherSummoning,
    shadowNova,
    voidSteal,
    iceBarrier,
    frigidSpines,
    frostWell,
    bonechillBarrier,
    blazingSpines,
    gravityWell,
    circulus,
    ghostWolf,
    fenrirWarmaster,
    freeblade,
    faieBloodwing,
    hearthSister,
    sleetDasher,
    snowChaser,
    iceElemental,
    winterMaerid,
    crystalCloaker,
    wolfRaven,
    cloudCaller,
    frosthornRhyno,
    frostiva,
    voiceOfTheWind,
    ancientGrove,
    draugarLord,
    ghostSeraphim,
    huldra,
    chromaticCold,
    flashFreeze,
    frigidCorona,
    frostfire,
    hailstonePrison,
    iceBlock,
    blindingSnowstorm,
    boundlessCourage,
    wintersWake,
    ravager,
    seismicElemental,
    whiteWyvern,
    aspectOfTheDrake,
    aspectOfTheFox,
    aspectOfTheMountain,
    iceSculpture,
    markOfSolitude,
    spiritOfTheWild,
    bur,
    theDredger,
    coldbiter,
    snowpiercer,
    avalanche,
    icebreakAmbush,
    polarity,
    bastion,
    loreweaver,
    theScientist,
    whiteWidow,
    windrunner,
    owlbeastSage,
    celebrant,
    ion,
    astralCrusader
  ]
};
