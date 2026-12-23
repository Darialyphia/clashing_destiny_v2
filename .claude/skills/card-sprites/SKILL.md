---
name: card-sprites
description: Create or change the animated sprite of a minion card. Use when a card needs new art, when the user gives feedback on a sprite made here (stance, proportions, attack, idle), or to tweak one of its clips.
---

A character is a posable 3D model, with simulated cloth, that `sprite.mjs` renders down to pixel art. A stance or a camera angle is then a few numbers to change, and every frame keeps the same volumes and light. Run it from the repo root; `--help` lists every command.

To change a character that already has a folder in `characters/`, first `render` it and `check` it untouched. When `check` says it differs from the installed sprite, the user retouched that one by hand: ask before replacing it. Then start at the step your change touches.

1. **Study the siblings.** Take the 3 or 4 cards of the same faction and role, and zoom on their `.png` in `packages/client/src/assets/cards/minions`. Done when you can state for this set: head size against body height, the palette of each material, where the light comes from, and what makes each silhouette recognisable.

2. **Model the character** in `characters/<card-id>/`. `dawnbell-warden` is the example to follow: `skeleton.mjs` (the ready pose and what its numbers mean), `body.mjs`, `gear.mjs`, `garments.mjs`, `model.mjs` (what the renderer calls), `clips.mjs`, `index.mjs`. Write only the breathing clip for now, then render it and compare:

   ```bash
   node .claude/skills/card-sprites/sprite.mjs render <card-id> breathing
   node .claude/skills/card-sprites/sprite.mjs lineup <card-id> <sibling> <sibling>
   ```

   Done when it holds its place in the lineup: as detailed as its neighbours, a **dynamic stance** (feet wide apart, chest turned from the hips, arms away from the body), a silhouette readable in flat black.

3. **Show the user the lineup** and take their feedback before animating: a change of design after this point means redoing every clip.

4. **Animate** the six clips. Done when you have looked at the sheet of each one and zoomed on every frame where parts cross.

5. **Check** until it prints `OK`:

   ```bash
   node .claude/skills/card-sprites/sprite.mjs check <card-id>
   ```

6. **Export**, then see it on the real board with the `run-client` skill (`packages/client/.claude/skills/run-client`). Done when you have seen it idle and attack in a game, with the influence number at the top right of the card readable.

7. **Wire it up**: the sprite id goes in the blueprint, and the `card-sounds` skill gives it sounds.

## Animation

- **Breathing and idle** are subtle: about 12 frames, rigid parts moving by whole pixels one after the other (torso, then head, then arms), and cloth holding each drawing for 3 frames (`hold`). Smoother than that reads as 3D rather than pixel art.
- **Attack**: the damage lands when the clip ends, so a shorter clip feels snappier. Spend the frames unevenly: a held wind-up, 1 frame for the swing itself, a held impact, a quick return to the ready pose.
- **Smears** are big torn crescents that live 3 or 4 frames: solid, shattering, cooling, shards. Give each one a thick leading edge and a direction that follows the weapon.
- **Particles** come from a cause (feet pushing off, the weapon hitting the ground) and each one moves, shrinks and cools.
- **Every clip but breathing** starts from the cloth that breathing leaves (`fromReady`), so the change from one to the other doesn't jump.
- **Death** ends on an empty or nearly empty canvas.

## Drawing

- Flat shapes moved around by a script look stiff however many you add. Depth comes from overlaps: a shoulder in front of the chest, a cape behind both, each with its own shadow.
- Keep the head as small as on the siblings, and hide the face behind a mask, a hood or a shadow: at this size a drawn face turns into a cartoon.
- Colors are the letters of `lib/palette.mjs`, sampled from the Lyonar sprites. Another faction adds its own colors and ramps there, sampled from its own sprites.
- When a limb pokes through cloth, give the cloth a depth bias (the third value a shade function returns).
