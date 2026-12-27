import {
  CARD_KINDS,
  RARITIES,
  type Rarity
} from '@game/engine/src/card/card.enums';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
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
import type { OpenerCard } from '@/card/components/packV2/usePackOpener';
import { usePrototype } from '../usePrototype';
import type {
  RitualScene,
  ScreenPoint,
  Slash
} from '@/pages/client.v2/packs/scene/RitualScene';
import {
  rollPack,
  type Luck,
  type PulledCard,
  type RolledPack
} from './rollPack';
import { useRitualAudio } from '@/pages/client.v2/packs/useRitualAudio';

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
/** the sprite sheet of what a card shows */
const spriteKeyOf = ({ art }: PulledCard['blueprint']) =>
  `cards/${art.default.sprite}`;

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
  /** how many the player has now */
  copies: number;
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

export const usePackRitual = ({
  scene,
  pointOf,
  middle
}: {
  scene: () => RitualScene | null;
  /** where a card is on screen */
  pointOf: (index: number) => ScreenPoint;
  /** where a legendary is shown */
  middle: () => ScreenPoint;
}) => {
  const { packs, collection, isMotionReduced, playSound } = usePrototype();
  const audio = useRitualAudio(playSound);
  const { cues } = audio;

  const phase = ref<RitualPhase>('idle');
  const cards = shallowRef<RitualCard[]>([]);
  const legend = ref<Legend | null>(null);
  const luck = ref<Luck>('legendary');
  let rolled: RolledPack | null = null;
  let nextKey = 0;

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
  const receive = ({ blueprint, isFoil }: PulledCard): RitualCard => {
    const { regular, foil } = collection.copies[blueprint.id];
    collection.receiveCards(blueprint.id, isFoil, 1);
    return reactive({
      blueprint,
      isFoil,
      key: nextKey++,
      isNew: regular + foil === 0,
      copies: regular + foil + 1,
      isFlipped: false,
      isAnticipating: false
    }) as RitualCard;
  };

  // --- opening
  const canOpen = computed(
    () =>
      packs.value > 0 &&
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
  };

  const charge = async (best: Rarity) => {
    const rank = rarityRank(best);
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
    // each strike could be the last
    await pause(isMotionReduced.value ? 500 : 900);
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
    if (!canOpen.value) return;
    const hadCards = cards.value.length > 0;
    if (hadCards) await clearCards();
    phase.value = 'placing';
    packs.value--;
    rolled = rollPack(luck.value);
    cards.value = rolled.cards.map(receive);
    const star = rolled.cards.find(
      ({ blueprint }) => revealRarity(blueprint.rarity) === 'legendary'
    );
    if (star) scene()?.preload(spriteKeyOf(star.blueprint));
    cues.play(PACK_SOUND_CUES.DRAG_PICKUP);
    await scene()?.place();
    scene()?.gather(false);
    await charge(bestRarity(rolled.cards.map(card => card.blueprint.rarity)));
  };

  /** cuts the pack where the blade went, or anywhere when it was only tapped */
  const cut = async (slash: Slash | null) => {
    if (phase.value !== 'ready' || !rolled) return;
    phase.value = 'cutting';
    cues.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    audio.play('slash');
    await scene()?.cut(slash);
    const best = bestRarity(rolled.cards.map(card => card.blueprint.rarity));
    audio.play('boom', rarityRank(best) / 3);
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
    if (!canReroll.value || !previous || !rolled) return;
    isRerollUsed.value = true;
    rerollingIndex.value = index;
    cues.play(PACK_SOUND_CUES.REROLL_DISSOLVE);
    await wait(DISSOLVE_MS + 250);
    collection.receiveCards(previous.blueprint.id, previous.isFoil, -1);
    const card = receive(rolled.reroll(index));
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
    luck,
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
