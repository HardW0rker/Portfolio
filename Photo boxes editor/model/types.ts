import type {
  BoxNormalized,
  PhotoItemNormalized,
  PhotoItemsNormalized,
} from '@entities/photo-item';
import type { DtoNormalized } from '@shared/services/api';
import type { MouseEvent, PointerEvent } from 'react';

/** A point on the photo in percent of its width and height, from the top-left corner. */
interface IPoint {
  /** From the left edge. */
  x: number;
  /** From the top edge. */
  y: number;
}

/** A corner of a box: `n` / `s` for the top or bottom edge, `w` / `e` for the left or right one. */
type BoxCorner = 'nw' | 'ne' | 'sw' | 'se';

/** What a press on the photo does: select or tick an item, or start dragging a box. */
type PhotoItemsMode = 'select' | 'add' | 'merge';

/** A box drag in progress. */
interface IBoxDrag {
  /** Draws a new box, moves a box, or moves one corner of it. */
  kind: 'draw' | 'move' | 'resize';
  /** Item whose box changes; null for a new item. */
  listingId: string | null;
  /** Where the press started. */
  origin: IPoint;
  /** The box when the press started. */
  start: BoxNormalized;
  /** The corner a resize moves. */
  corner: BoxCorner;
}

/** An item that has a box on the photo. */
type BoxedPhotoItemNormalized = DtoNormalized<PhotoItemNormalized, { box: BoxNormalized }>;

/** What decides what a press on the photo does. */
interface IPressContext {
  /** The selected item; null for none. */
  selectedId: string | null;
  /** What a press does. */
  mode: PhotoItemsMode;
  /** The viewer may change boxes. */
  canEdit: boolean;
  /** How far from a corner a press grabs it, in percent of the photo's width and height. */
  reach: IPoint;
}

/** A drag the overlay is running. */
interface IActiveDrag {
  /** What the press started. */
  drag: IBoxDrag;
  /** The box at the last move. */
  box: BoxNormalized;
  /** Where the press was on the screen, in px from the viewport's left edge. */
  pressX: number;
  /** Where the press was on the screen, in px from the viewport's top edge. */
  pressY: number;
  /** The pointer went further than a tap's jitter: the release saves. */
  isMoved: boolean;
  /** The pointer that pressed: the moves and the release of any other one are not this drag's. */
  pointerId: number;
  /** The shown box the drag changes. */
  target: IDraftTarget;
}

/** What a press on the photo does. */
type PressAction =
  | { type: 'select'; listingId: string | null }
  | { type: 'toggle'; listingId: string }
  | { type: 'drag'; drag: IBoxDrag };

/**
 * A box shown in place of the item's saved one, or a new item's box: while it is dragged, typed or
 * saved, then until a list that holds it lands.
 */
interface IBoxDraft {
  /** Item of the box; null for a new item. */
  listingId: string | null;
  /** The box as dragged, typed or saved. */
  box: BoxNormalized;
  /** When its last save, which went through, was sent (ms since the epoch); null until then. */
  sentAt: number | null;
  /** The listing a new item's box created; null before. */
  createdId: string | null;
}

/** The shown boxes, by the item's id, or by the draw's own token for a new item. */
type BoxDrafts = Readonly<Record<string, IBoxDraft>>;

/** Which shown box a change goes to. */
interface IDraftTarget {
  /** The item's id, or the draw's own token for a new item. */
  key: string;
  /** Item of the box; null for a new item. */
  listingId: string | null;
}

/** How the last save of a box went. */
interface IBoxSaveResult {
  /** The item saved, or the listing a new box created; null when refused. */
  savedId: string | null;
  /** The latest box given to save. */
  box: BoxNormalized;
  /** When the last request was sent, in ms since the epoch. */
  sentAt: number;
}

/** The requests of the items editor; each resolves to whether the server took it. */
interface IPhotoItemActions {
  /** Creates a draft with the photo and this box; resolves to its id, or null when refused. */
  createItem: (box: BoxNormalized) => Promise<string | null>;
  /** Sets the item's box; null gives it the whole photo. */
  setBox: (listingId: string, box: BoxNormalized | null) => Promise<boolean>;
  /** Merges the listings into the first one, which gets this box on the photo. */
  merge: (listingIds: string[], box: BoxNormalized | null) => Promise<boolean>;
  /** Marks the listing as waiting for a photo of its own. */
  markAwaiting: (listingId: string) => Promise<boolean>;
  /** Deletes the listing. */
  deleteListing: (listingId: string) => Promise<boolean>;
  /** A request is in flight. */
  isPending: boolean;
}

/** What the editor's state hands to the photo and the list. */
interface IPhotoItemsEditorState {
  /** The item whose box is highlighted and edited; null for none. */
  selectedId: string | null;
  /** What a press on the photo does. */
  mode: PhotoItemsMode;
  /** Items ticked for a merge, in the order they were ticked: the first keeps its texts. */
  checkedIds: string[];
  /** A request is in flight. */
  isPending: boolean;
  /** Selects an item, or clears the selection. */
  select: (listingId: string | null) => void;
  /** Switches the mode; ticks are dropped. */
  changeMode: (mode: PhotoItemsMode) => void;
  /** Ticks or unticks an item for a merge. */
  toggle: (listingId: string) => void;
  /** Saves a box: a new item for null, else the item's box. Resolves to its id; null if refused. */
  commitBox: (listingId: string | null, box: BoxNormalized | null) => Promise<string | null>;
  /** Merges the ticked items into the first one, with the box around all their boxes. */
  merge: () => Promise<void>;
  /** Marks an item as waiting for a photo of its own. */
  markAwaiting: IPhotoItemActions['markAwaiting'];
  /** Deletes an item's listing. */
  deleteListing: IPhotoItemActions['deleteListing'];
}

/** What a request of the items editor settled with. */
interface IMutationOutcome {
  /** Set when the request was refused. */
  error?: unknown;
}

/** Box saves of the photo's items, one request in flight per item. */
interface IBoxSaves {
  /**
   * Saves a box: a new item at once, else the item's box, sent once the item's save in flight
   * settles; only the latest box saved meanwhile is sent.
   */
  save: (target: IDraftTarget, box: BoxNormalized) => void;
}

/** A box as the overlay draws it. */
interface IShownBox {
  /** Unique among the shown boxes: the item's id, or the draw's own token for a new one. */
  key: string;
  /** Item of the box; null for a new one being drawn. */
  listingId: string | null;
  /** The item's number in the list, from 1; 0 for a new one. */
  number: number;
  /** The box, as dragged when it is. */
  box: BoxNormalized;
  /** The item is selected. */
  isSelected: boolean;
  /** The item's listing is on Avito: the box is read-only. */
  isLocked: boolean;
  /** The item is ticked for a merge. */
  isChecked: boolean;
  /** The corners can be dragged. */
  hasHandles: boolean;
}

/** What the photo's overlay needs to turn presses and keys into boxes. */
interface IBoxCanvasArgs {
  /** The photo's workspace. */
  workspaceId: number;
  /** The photo and its items as saved. */
  photo: PhotoItemsNormalized;
  /** The editor's state. */
  editor: Pick<IPhotoItemsEditorState, 'selectedId' | 'mode' | 'select' | 'toggle' | 'commitBox'>;
  /** The viewer may change boxes. */
  canEdit: boolean;
}

/** What the overlay's pointer and key handlers share. */
interface IBoxInputArgs extends IBoxCanvasArgs {
  /** Shows a box in place of the item's saved one, or a new item's box, without saving it. */
  showBox: (target: IDraftTarget, box: BoxNormalized) => void;
  /** Shows the box and saves it; a refused box goes back to the saved one. */
  commit: (target: IDraftTarget, box: BoxNormalized) => void;
  /** Drops this shown box. */
  clear: (key: string) => void;
  /** The shown boxes. */
  drafts: BoxDrafts;
}

/** Pointer handlers of the overlay: a press selects, ticks or starts a drag; a release saves. */
interface IBoxPointerHandlers {
  /** Picks what the press does. */
  onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
  /** Drags the box. */
  onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
  /** Saves the dragged box. */
  onPointerUp: (event: PointerEvent<SVGSVGElement>) => void;
  /** Drops the drag. */
  onPointerCancel: (event: PointerEvent<SVGSVGElement>) => void;
  /** Ticks an item for a merge. */
  onClick: (event: MouseEvent<SVGSVGElement>) => void;
}

/** A running drag of a box: started by a press, moved, then saved on release. */
interface IBoxDragHandlers extends Omit<IBoxPointerHandlers, 'onPointerDown' | 'onClick'> {
  /** Starts dragging from this press. */
  start: (event: PointerEvent<SVGSVGElement>, drag: IBoxDrag) => void;
  /** Drops the running drag and the box it shows; true when a drag was running. */
  drop: () => boolean;
}

/** The overlay's shown boxes and pointer handlers. */
interface IBoxCanvasState {
  /** The boxes shown in place of saved ones, and new items' boxes. */
  drafts: BoxDrafts;
  /** Pointer handlers for the overlay. */
  handlers: IBoxPointerHandlers;
}

export type {
  BoxCorner,
  BoxDrafts,
  BoxedPhotoItemNormalized,
  IActiveDrag,
  IBoxCanvasArgs,
  IBoxCanvasState,
  IBoxDraft,
  IBoxDrag,
  IBoxDragHandlers,
  IBoxInputArgs,
  IBoxPointerHandlers,
  IBoxSaveResult,
  IBoxSaves,
  IDraftTarget,
  IMutationOutcome,
  IPhotoItemActions,
  IPhotoItemsEditorState,
  IPoint,
  IPressContext,
  IShownBox,
  PhotoItemsMode,
  PressAction,
};
