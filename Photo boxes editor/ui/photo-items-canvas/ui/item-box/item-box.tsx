import classNames from 'classnames';
import type { ReactElement } from 'react';

import type { IItemBoxProps } from './item-box.types';

import './item-box.scss';

const ItemBox = ({ shown }: IItemBoxProps): ReactElement => {
  const { box, isSelected, isLocked, isChecked } = shown;
  //#region STYLES
  const boxClass = classNames('item-box', {
    'item-box_selected': isSelected,
    'item-box_locked': isLocked,
    'item-box_checked': isChecked,
  });
  //#endregion

  return <rect className={boxClass} x={box.x} y={box.y} width={box.w} height={box.h} />;
};

export { ItemBox };
