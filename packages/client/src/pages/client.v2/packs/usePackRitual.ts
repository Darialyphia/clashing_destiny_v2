import {
  CARD_KINDS,
  RARITIES,
  type Rarity
} from '@game/engine/src/card/card.enums';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import { api } from '@game/api';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import {
  PACK_SOUND_CUES,
  STINGERS
} from '@/card/components/packV2/audio/packAudio';
import { bestRarity, rarityRank } from '@/card/components/packV2/packRarity';
import {
  isRarityUpgrade,
  revealRarity,
  type CardReveal
} from '@/card/components/packV2/revealLadder';
import type {
  BoosterPackSource,
  OpenedBoosterPack
} from '@/card/components/packV2/packOpener.types';
import type { OpenerCard } from '@/card/components/packV2/usePackOpener';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';
import { useStage } from '@/client-v2/composables/useStage';
import type { RitualScene, ScreenPoint, Slash } from './scene/RitualScene';
import { useRitualAudio } from './useRitualAudio';

/** the sprite sheet of what a card shows */
const spriteKeyOf = ({ art }: BoosterPackCardEntry['blueprint']) =>
  `cards/${art.default.sprite}`;

/**
 * - idle: the packs turn around the altar
 * - placing: one flies to the altar
 * - charging: lightning strikes it, once for each rarity up to the best it holds
 * - ready: it waits for the blade
 * - cutting: it is cut in two, and bursts
 * - dealing: the cards fly out of it
 * - arc: they wait to be flipped
 * - grid: they are all known
 * - clearing: the altar swallows them
 */
export type RitualPhase =
  | 'idle'
  | 'placing'
  | 'charging'
  | 'ready'
  | 'cutting'
  | 'dealing'
  | 'arc'
  | 'grid'
  | 'clearing';

export type RitualCard = OpenerCard & {
  key: number;
  /** the player had no copy of it, foil or not */
  isNew: boolean;
  /** how many the player has now, null while that isn’t known */
  copies: number | null;
};

/**
 * The entrance of a legendary, one tap away from its next step:
 * - focus: its card comes to the middle, something beats inside
 * - shown: what it holds stands on the altar
 * - leaving: it turns back into light
 * - landed: the light is a card
 */
export type Legend = {
  index: number;
  step: 'focus' | 'shown' | 'leaving' | 'landed';
  /** how many times it has beaten: see BEATS */
  beats: number;
  /** its blow has landed: its name can be read */
  isNamed: boolean;
};

const BY_RANK: Rarity[] = [
  RARITIES.COMMON,
  RARITIES.RARE,
  RARITIES.EPIC,
  RARITIES.LEGENDARY
];
/** the heartbeats of a legendary card: after how long, how strong */
export const BEATS = [
  { after: 850, power: 0.2 },
  { after: 650, power: 0.55 },
  { after: 480, power: 1 }
];
export const DEAL_MS = 1350;
export const CLEAR_MS = 750;
/** how long the last card that was flipped is looked at before they all settle */
const LINGER_MS = { common: 900, rare: 1100, epic: 2000, legendary: 500 };
const DISSOLVE_MS = 600;

/** The opening of the packs of the player: what happens, in what order, and to which cards. */
export const usePackRitual = ({
  source,
  scene,
  pointOf,
  middle,
  onOpenError,
  onRerollError
}: {
  source: BoosterPackSource;
  scene: () => RitualScene | null;
  /** where a card is on screen */
  pointOf: (index: number) => ScreenPoint;
  /** where a legendary is shown */
  middle: () => ScreenPoint;
  onOpenError: (error: unknown) => void;
  onRerollError: (error: unknown) => void;
}) => {
  const { isMotionReduced, playSound } = useStage();
  const audio = useRitualAudio(playSound);
  const { cues } = audio;

  const phase = ref<RitualPhase>('idle');
  const cards = shallowRef<RitualCard[]>([]);
  const legend = ref<Legend | null>(null);
  /** the pack whose cards are on the table */
  let opened: OpenedBoosterPack | null = null;
  let nextKey = 0;

  // the ones that were taken are only gone once the server says so
  const takenIds = ref(new Set<string>());
  const packs = computed(() =>
    source.packs.value?.filter(({ id }) => !takenIds.value.has(id))
  );
  const packCount = computed(() => packs.value?.length ?? 0);
  /** the kind of the pack on the table, or of the next one */
  const openedType = ref<string | null>(null);
  const packType = computed(
    () => openedType.value ?? packs.value?.[0]?.type ?? null
  );

  const isShowing = computed(
    () => phase.value === 'arc' || phase.value === 'grid'
  );
  const isBusy = computed(
    () =>
      !!legend.value || rerollingIndex.value !== null || isRevealingAll.value
  );

  // the player can leave in the middle of it: what waits then never goes on
  let isGone = false;
  const wait = (ms: number) =>
    new Promise<void>(resolve =>
      setTimeout(() => {
        if (!isGone) resolve();
      }, ms)
    );

  const whileHere = <T>(request: Promise<T>) =>
    new Promise<T>((resolve, reject) => {
      request.then(
        result => {
          if (!isGone) resolve(result);
        },
        error => {
          if (!isGone) reject(error);
        }
      );
    });

  // --- a tap cuts the current wait short
  let isRushed = false;
  const rushes = new Set<() => void>();
  const pause = (ms: number) => {
    if (isRushed && !isGone) return Promise.resolve();
    return new Promise<void>(resolve => {
      const done = () => {
        clearTimeout(timeout);
        rushes.delete(done);
        if (!isGone) resolve();
      };
      const timeout = setTimeout(done, ms);
      rushes.add(done);
    });
  };
  const rush = () => {
    isRushed = true;
    [...rushes].forEach(done => done());
  };

  // --- the cards the player gets
  const { data: ownedCards } = useAuthedQuery(api.cards.myCollection, {});
  /** how many copies of each card there were before the pack, null when it isn’t known */
  let copies: Map<string, number> | null = null;
  const countCopies = () => {
    copies = ownedCards.value ? new Map() : null;
    for (const { blueprintId, copiesOwned } of ownedCards.value ?? []) {
      copies!.set(blueprintId, (copies!.get(blueprintId) ?? 0) + copiesOwned);
    }
  };
  const addCopies = (id: string, added: number) => {
    if (!copies) return null;
    const total = (copies.get(id) ?? 0) + added;
    copies.set(id, total);
    return total;
  };
  const receive = ({ blueprint, isFoil }: BoosterPackCardEntry): RitualCard => {
    const total = addCopies(blueprint.id, 1);
    return reactive({
      blueprint,
      isFoil,
      key: nextKey++,
      isNew: total === 1,
      copies: total,
      isFlipped: false,
      isAnticipating: false
    }) as RitualCard;
  };
  const bestOf = (cards: BoosterPackCardEntry[]) =>
    bestRarity(cards.map(card => card.blueprint.rarity));

  // --- opening
  const canOpen = computed(
    () =>
      packCount.value > 0 &&
      (phase.value === 'idle' || (phase.value === 'grid' && !isBusy.value))
  );

  let settling: ReturnType<typeof setTimeout> | undefined;
  const clearCards = async () => {
    clearTimeout(settling);
    phase.value = 'clearing';
    cues.play(PACK_SOUND_CUES.REROLL_DISSOLVE);
    await wait(CLEAR_MS);
    scene()?.swallow();
    scene()?.rest();
    cards.value = [];
    openedType.value = null;
  };

  const charge = async (request: Promise<OpenedBoosterPack>) => {
    const strike = (stage: number) => {
      scene()?.strike(stage, BY_RANK[stage]);
      audio.play('thunder', stage / 3);
    };
    phase.value = 'charging';
    isRushed = false;
    scene()?.strike(0, null);
    audio.play('slam');
    cues.play(PACK_SOUND_CUES.CHARGE_LOOP);

    let stage = 0;
    // what it holds is on its way from the server
    const [contents] = await Promise.all([
      whileHere(request),
      pause(isMotionReduced.value ? 500 : 900)
    ]);
    opened = contents;
    cards.value = contents.cards.map(receive);
    const star = contents.cards.find(
      ({ blueprint }) => revealRarity(blueprint.rarity) === 'legendary'
    );
    if (star) scene()?.preload(spriteKeyOf(star.blueprint));
    const rank = rarityRank(bestOf(contents.cards));
    // each strike could be the last
    while (stage < rank && !isRushed) {
      if (stage === 2) {
        // the light and the sound go out before the last one
        cues.stop(PACK_SOUND_CUES.CHARGE_LOOP);
        scene()?.blackout(450);
        await pause(450);
        cues.play(PACK_SOUND_CUES.CHARGE_LOOP);
      }
      stage++;
      strike(stage);
      await pause(850 + stage * 120);
    }
    if (stage < rank) strike(rank);
    if (!isRushed) audio.play('swell', 0.6);
    await pause(600);
    phase.value = 'ready';
    scene()?.hold();
  };

  /** opens the pack in hand, or the next one */
  const open = async () => {
    const pack = packs.value?.[0];
    if (!canOpen.value || !pack) return;
    takenIds.value.add(pack.id);
    countCopies();
    // asked for at once: the show hides how long it takes
    const request = source.open(pack.id);
    // it is only waited for later: an early failure is not lost
    request.catch(() => {});

    if (cards.value.length) await clearCards();
    phase.value = 'placing';
    openedType.value = pack.type;
    opened = null;
    cues.play(PACK_SOUND_CUES.DRAG_PICKUP);
    const placed = scene()?.place();
    scene()?.setPackCount(packCount.value);
    await placed;
    scene()?.gather(false);
    try {
      await charge(request);
    } catch (error) {
      cues.stop(PACK_SOUND_CUES.CHARGE_LOOP);
      onOpenError(error);
      await scene()?.giveBack();
      takenIds.value.delete(pack.id);
      openedType.value = null;
      phase.value = 'idle';
      scene()?.gather(true);
    }
  };

  /** cuts the pack where the blade went, or anywhere when it was only tapped */
  const cut = async (slash: Slash | null) => {
    if (phase.value !== 'ready' || !opened) return;
    phase.value = 'cutting';
    cues.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    audio.play('slash');
    await scene()?.cut(slash);
    audio.play('boom', rarityRank(bestOf(opened.cards)) / 3);
    audio.file('sfx_loot_crate_explode');
    isRerollUsed.value = false;
    phase.value = 'dealing';
    isRushed = false;
    await pause(DEAL_MS);
    phase.value = 'arc';
  };

  /** back to the packs */
  const finish = async () => {
    if (phase.value !== 'grid' || isBusy.value) return;
    await clearCards();
    phase.value = 'idle';
    scene()?.gather(true);
  };

  // --- flipping
  const revealOf = (card: RitualCard): CardReveal => {
    const { rarity } = card.blueprint;
    return {
      rarity,
      isFoil: card.isFoil,
      upgradedFrom: isRarityUpgrade(card.rerolledFrom, rarity)
        ? card.rerolledFrom
        : undefined
    };
  };
  const playReveal = (reveal: CardReveal) => {
    const rarity = revealRarity(reveal.rarity);
    cues.play(STINGERS[rarity]);
    if (rarity === 'epic') audio.play('thunder', 0.7);
    if (reveal.isFoil) cues.play(PACK_SOUND_CUES.FOIL_SHIMMER);
    if (reveal.upgradedFrom) cues.play(PACK_SOUND_CUES.RARITY_UPGRADE);
  };

  const enter = async (index: number, card: RitualCard) => {
    const { blueprint, isFoil } = card;
    const reveal = revealOf(card);
    const stage = scene();
    if (!stage) return;
    legend.value = { index, step: 'focus', beats: 0, isNamed: false };
    card.isAnticipating = true;
    stage.focus(pointOf(index), blueprint.rarity);
    audio.play('swell', 2.3);
    isRushed = false;
    for (const { after, power } of BEATS) {
      await pause(after);
      if (isRushed) break;
      legend.value.beats++;
      stage.beat(middle(), power);
      audio.play('heartbeat', power);
    }
    await pause(380);
    stage.blackout(300);
    await pause(300);

    // out of sight
    card.isAnticipating = false;
    card.isFlipped = true;
    legend.value.step = 'shown';
    isRushed = false;
    const sounds = (blueprint as MinionBlueprint).sounds;
    audio.play('boom', 1);
    audio.play('fanfare');
    audio.file('sfx_summonlegendary');
    await stage.summon(
      spriteKeyOf(blueprint),
      blueprint.kind !== CARD_KINDS.MINION,
      isFoil
    );
    if (isFoil) cues.play(PACK_SOUND_CUES.FOIL_SHIMMER);
    await pause(420);
    if (sounds?.attack) audio.file(sounds.attack);
    void stage.flourish(() => {
      if (legend.value?.index !== index) return;
      legend.value.isNamed = true;
      audio.play('slam');
      if (sounds?.dealDamage) audio.file(sounds.dealDamage);
    });
    await pause(4200);

    legend.value.step = 'leaving';
    isRushed = false;
    await stage.dismiss(middle());
    legend.value.step = 'landed';
    stage.reveal(middle(), reveal);
    playReveal(reveal);
    await pause(1300);
    legend.value = null;
  };

  const flip = async (index: number) => {
    const card = cards.value[index];
    if (!isShowing.value || !card || legend.value) return;
    if (card.isFlipped || card.isAnticipating) return;
    const reveal = revealOf(card);
    const rarity = revealRarity(reveal.rarity);

    if (rarity === 'legendary') await enter(index, card);
    else {
      if (rarity === 'epic' && !isHurried && !isMotionReduced.value) {
        card.isAnticipating = true;
        scene()?.anticipate(pointOf(index), reveal.rarity);
        audio.play('swell', 0.55);
        await wait(620);
        card.isAnticipating = false;
      }
      card.isFlipped = true;
      scene()?.reveal(pointOf(index), reveal);
      playReveal(reveal);
    }

    if (phase.value === 'arc' && cards.value.every(card => card.isFlipped)) {
      clearTimeout(settling);
      settling = setTimeout(() => {
        if (phase.value === 'arc') phase.value = 'grid';
      }, LINGER_MS[rarity]);
    }
  };

  // --- all of them, the best one last
  const isRevealingAll = ref(false);
  let isHurried = false;
  const canRevealAll = computed(
    () =>
      phase.value === 'arc' &&
      !isBusy.value &&
      cards.value.some(card => !card.isFlipped)
  );
  const revealAll = async () => {
    if (!canRevealAll.value) return;
    isRevealingAll.value = true;
    isHurried = isRushed = false;
    cues.play(PACK_SOUND_CUES.REVEAL_ALL);
    const order = cards.value
      .map((card, index) => ({
        index,
        rank: rarityRank(card.blueprint.rarity)
      }))
      .sort((a, b) => a.rank - b.rank || a.index - b.index);
    for (const { index, rank } of order) {
      if (cards.value[index].isFlipped) continue;
      await pause(rank ? 750 : 110);
      if (isHurried) await wait(rank ? 260 : 40);
      await flip(index);
      isRushed = false;
    }
    isRevealingAll.value = isHurried = false;
  };

  // --- one card of the pack can be traded for another
  const isRerollUsed = ref(false);
  const rerollingIndex = ref<number | null>(null);
  const canReroll = computed(
    () => phase.value === 'grid' && !isRerollUsed.value && !isBusy.value
  );
  const reroll = async (index: number) => {
    const previous = cards.value[index];
    if (!canReroll.value || !previous || !opened) return;
    isRerollUsed.value = true;
    rerollingIndex.value = index;
    cues.play(PACK_SOUND_CUES.REROLL_DISSOLVE);
    const [result] = await Promise.all([
      whileHere(source.reroll(opened.packId, index)).then(
        entry => ({ entry }),
        (error: unknown) => ({ error })
      ),
      wait(DISSOLVE_MS + 250)
    ]);
    if ('error' in result) {
      onRerollError(result.error);
      rerollingIndex.value = null;
      isRerollUsed.value = false;
      return;
    }
    addCopies(previous.blueprint.id, -1);
    const card = receive(result.entry);
    card.rerolledFrom = previous.blueprint.rarity;
    cards.value = cards.value.with(index, card);
    await wait(900);
    rerollingIndex.value = null;
    await flip(index);
  };

  /** a tap anywhere: true when it hurried something */
  const tap = () => {
    if (legend.value) {
      if (legend.value.step !== 'leaving') rush();
      return true;
    }
    if (isRevealingAll.value) {
      isHurried = true;
      return true;
    }
    if (phase.value === 'charging' || phase.value === 'dealing') {
      rush();
      return true;
    }
    return phase.value !== 'arc' && phase.value !== 'grid';
  };

  onScopeDispose(() => {
    isGone = true;
    clearTimeout(settling);
    cues.stop(PACK_SOUND_CUES.CHARGE_LOOP);
  });

  return {
    audio,
    phase,
    cards,
    legend,
    packs,
    packCount,
    packType,
    isShowing,
    isBusy,
    canOpen,
    open,
    cut,
    finish,
    flip,
    canRevealAll,
    revealAll,
    isRerollUsed,
    rerollingIndex,
    canReroll,
    reroll,
    tap
  };
};
export type PackRitual = ReturnType<typeof usePackRitual>;
