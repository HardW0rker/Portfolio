import type { ReactElement } from 'react';

import { getCornerPoint } from '../../../../lib/box-geometry';
import { BOX_CORNERS } from '../../../../model';
import type { IItemMarksProps } from './item-marks.types';

import './item-marks.scss';

// Drawn on a layer without a viewBox, where percents keep the number and the handles unstretched.
const ItemMarks = ({ shown }: IItemMarksProps): ReactElement => {
  const { box, number, hasHandles } = shown;
  //#region COMPUTED
  const handles = hasHandles ? BOX_CORNERS.map((corner) => getCornerPoint(box, corner)) : [];
  //#endregion

  return (
    <g>
      {number > 0 && (
        <text className="item-marks__number" x={`${box.x}%`} y={`${box.y}%`} dx="4" dy="16">
          {number}
        </text>
      )}
      {handles.map(({ x, y }) => (
        <circle key={`${x}-${y}`} className="item-marks__handle" cx={`${x}%`} cy={`${y}%`} r="8" />
      ))}
    </g>
  );
};

export { ItemMarks };
