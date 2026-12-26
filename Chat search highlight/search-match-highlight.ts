/** Name the painted matches go under in the CSS highlight registry and `::highlight()`. */
const SEARCH_MATCH_HIGHLIGHT = 'chat-search-match';

const isHighlightSupported = (): boolean =>
  typeof CSS !== 'undefined' && 'highlights' in CSS;

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Paints the words wherever they occur in the element's text through the CSS Custom Highlight
 * API, leaving the DOM itself untouched. Replaces whatever was painted before; a browser
 * without the API paints nothing.
 *
 * @example
 * highlightSearchMatches(messageElement, ['трансфера', 'аэропорт']);
 */
export const highlightSearchMatches = (
  root: HTMLElement,
  words: string[]
): void => {
  if (!isHighlightSupported()) {
    return;
  }

  const ranges: Range[] = [];

  if (words.length) {
    // the longer word first, so «трансфера» is not cut short at «трансфер»
    const pattern = new RegExp(
      [...words]
        .sort((a, b) => b.length - a.length)
        .map(escapeRegExp)
        .join('|'),
      'giu'
    );
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const match of Array.from(
        node.textContent?.matchAll(pattern) ?? []
      )) {
        const range = new Range();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        ranges.push(range);
      }
    }
  }

  CSS.highlights.set(SEARCH_MATCH_HIGHLIGHT, new Highlight(...ranges));
};

/**
 * Removes what `highlightSearchMatches` painted.
 *
 * @example
 * clearSearchMatches();
 */
export const clearSearchMatches = (): void => {
  if (isHighlightSupported()) {
    CSS.highlights.delete(SEARCH_MATCH_HIGHLIGHT);
  }
};
