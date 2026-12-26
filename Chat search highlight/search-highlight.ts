/** A piece of a search fragment: plain text or a word the search matched. */
export interface SearchHighlightPart {
  /** Text of the piece, with the markup stripped. */
  text: string;
  /** Whether the search matched this piece. */
  isMatch: boolean;
  /** Where the piece starts in the stripped fragment — unique among its pieces. */
  start: number;
}

const HIGHLIGHT_TAG = /<\/?em>/;
const HIGHLIGHTED_WORD = /<em>(.*?)<\/em>/g;

/**
 * Words the search matched across its fragments, as the message spells them — the search
 * finds word forms, so «трансфер» may have matched «трансфера». Each word once, lower-cased.
 *
 * @example
 * getSearchMatchedWords(['<em>Трансфера</em> нет', 'нужен <em>трансфера</em>']);
 * // ['трансфера']
 */
export const getSearchMatchedWords = (fragments: string[]): string[] =>
  Array.from(
    new Set(
      fragments.flatMap(fragment =>
        Array.from(fragment.matchAll(HIGHLIGHTED_WORD), ([, word]) =>
          word.toLowerCase()
        )
      )
    )
  );

/**
 * Splits a search fragment marked up with `<em>` into plain and matched pieces, so it can be
 * painted as text — the fragment is a user's message and is never rendered as HTML.
 *
 * @example
 * splitSearchHighlight('Услуги <em>трансфера</em> для');
 * // [
 * //   { text: 'Услуги ', isMatch: false, start: 0 },
 * //   { text: 'трансфера', isMatch: true, start: 7 },
 * //   { text: ' для', isMatch: false, start: 16 }
 * // ]
 */
export const splitSearchHighlight = (
  fragment: string
): SearchHighlightPart[] => {
  let start = 0;

  return fragment.split(HIGHLIGHT_TAG).flatMap((text, index) => {
    const part = { text, isMatch: index % 2 === 1, start };
    start += text.length;

    return text ? [part] : [];
  });
};
