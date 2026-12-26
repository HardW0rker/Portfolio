import type { BoxCorner, IPoint, PhotoItemsMode } from './types';

/** Smallest side of a box drawn or resized in the editor, in percent of the photo. */
const MIN_BOX_SIDE = 2;

/** How far from a corner of the selected box a press still grabs it, in screen px. */
const CORNER_REACH_PX = 22;

/** How far a press may wander, in screen px, and still be a tap that only selects. */
const TAP_SLOP_PX = 6;

const BOX_CORNERS: readonly BoxCorner[] = ['nw', 'ne', 'sw', 'se'];

const OPPOSITE_CORNERS = {
  nw: 'se',
  ne: 'sw',
  sw: 'ne',
  se: 'nw',
} as const satisfies Record<BoxCorner, BoxCorner>;

/** Arrow keys and the step each moves a box by (or, with Shift, its size by), in percent. */
const ARROW_STEPS: Readonly<Record<string, IPoint>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * Where the arrow keys belong to the element itself: a field, a dialog, a menu or a list box. An
 * open MUI modal focuses its own container, which holds the `dialog` role rather than sits in it.
 */
const KEY_OWNERS_SELECTOR =
  'input, textarea, select, [role="dialog"], [role="menu"], [role="listbox"], .MuiModal-root';

const MODE_HINT_KEYS = {
  select: 'photo-items:page.hint',
  add: 'photo-items:modes.addHint',
  merge: 'photo-items:modes.mergeHint',
} as const satisfies Record<PhotoItemsMode, string>;

export {
  ARROW_STEPS,
  BOX_CORNERS,
  CORNER_REACH_PX,
  KEY_OWNERS_SELECTOR,
  MIN_BOX_SIDE,
  MODE_HINT_KEYS,
  OPPOSITE_CORNERS,
  TAP_SLOP_PX,
};
