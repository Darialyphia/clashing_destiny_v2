---
name: card-sounds
description: Map Duelyst sounds onto card blueprints (the `sounds` property). Use after adding new minions, spells, artifacts or secrets, or when the user asks to give a card the sounds of a Duelyst card.
---

`map-sounds.mjs` finds the Duelyst card, resolves its audio files and writes the `sounds` block into the blueprint. Run it from the repo root; `--help` lists every form.

1. **List** the cards without sounds:

   ```bash
   node .claude/skills/card-sounds/map-sounds.mjs
   ```

2. **Check the matches.** `matches X [Identifier]` is a name or identifier match, safe to apply. Among the nearest names, take one yourself only when it is the same card spelled differently ("Argeon Highmane" is "Argeon Highmayne"). A merely similar name is another card: "Soul Arbiter" is not "Crystal Arbiter".

3. **Ask the user** for the Duelyst card to use for everything else, in one message listing all the cards left. They pick by ear and theme, so leave those cards without sounds until they answer.

4. **Apply**, the mapped cards by name or Duelyst identifier:

   ```bash
   node .claude/skills/card-sounds/map-sounds.mjs sunbreaker chronomancer=duskweaver "borrowed-time=whisper of the sands"
   ```

   Done when every line says `OK`, and listing again shows only cards the user chose to leave out.

5. **Report** each card whose Duelyst name differs from ours, so the user can correct it.

## Reference

- Duelyst's displayed names and identifiers often differ: `KingsGuard` shows as "Crestfallen", `MoveMan` as "Bakezori". The script searches both, and names win.
- A card without `sounds` falls back to the game's generic ones, so skipping a card is fine.
- Tutorial cards that reuse another card's sprite take that card's sounds: map them to the Duelyst card behind it.
- `duelyst-sounds.json` was extracted from `app/sdk/cards/factory`, `app/data/resources.js` and the English `cards.json` of [open-duelyst](https://github.com/open-duelyst/duelyst). Its sounds already have our names: `play` is Duelyst's `apply`, `dealDamage` its `attackDamage`, `takeDamage` its `receiveDamage`. Every file it names is in `packages/client/src/assets/sfx`.
