import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { KEYWORDS } from '@game/engine/src/card/card-keywords';
import { isFunction, isString } from '@game/shared';

/** Whether a text is in the name, the rules, the tags or the keywords of a card. */
export const matchesCardSearch = (card: CardBlueprint, text: string) => {
  const searchText = text.toLocaleLowerCase();
  const description = isFunction(card.description)
    ? card.description()
    : card.description;
  return (
    card.name.toLocaleLowerCase().includes(searchText) ||
    description.toLocaleLowerCase().includes(searchText) ||
    card.tags.some(tag => tag.toLocaleLowerCase().includes(searchText)) ||
    (card as any).subKind?.toLocaleLowerCase().includes(searchText) ||
    Object.values(KEYWORDS).some(k => {
      return (
        (k.name.toLocaleLowerCase().includes(searchText) &&
          description.includes(searchText)) ||
        k.aliases.some(alias => {
          return isString(alias)
            ? alias.includes(searchText) &&
                description
                  .toLocaleLowerCase()
                  .includes(alias.toLocaleLowerCase())
            : searchText.match(alias) &&
                description.toLocaleLowerCase().match(alias);
        })
      );
    })
  );
};
