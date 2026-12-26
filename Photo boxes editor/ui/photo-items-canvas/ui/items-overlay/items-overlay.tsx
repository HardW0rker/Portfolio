import classNames from 'classnames';
import type { ReactElement } from 'react';

import { getShownBoxes } from '../../../../lib/shown-boxes';
import { useBoxCanvas } from '../../../../model';
import { ItemBox } from '../item-box';
import { ItemMarks } from '../item-marks';
import type { IItemsOverlayProps } from './items-overlay.types';

import './items-overlay.scss';

const ItemsOverlay = (props: IItemsOverlayProps): ReactElement => {
  const { workspaceId, photo, editor, canEdit } = props;
  //#region HOOK
  const { drafts, handlers } = useBoxCanvas({ workspaceId, photo, editor, canEdit });
  //#endregion

  //#region COMPUTED
  const boxes = getShownBoxes(photo, drafts, editor, canEdit);
  //#endregion

  //#region STYLES
  const boxesClass = classNames('items-overlay__boxes', {
    'items-overlay__boxes_editable': canEdit && editor.mode !== 'merge',
  });
  //#endregion

  return (
    <div className="items-overlay">
      <svg
        className={boxesClass}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        {...handlers}
      >
        {boxes.map((shown) => (
          <ItemBox key={shown.key} shown={shown} />
        ))}
      </svg>
      <svg className="items-overlay__marks" aria-hidden="true">
        {boxes.map((shown) => (
          <ItemMarks key={shown.key} shown={shown} />
        ))}
      </svg>
    </div>
  );
};

export { ItemsOverlay };
