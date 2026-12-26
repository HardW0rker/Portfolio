import type { IShownBox } from '../../../../model';

interface IItemBoxProps {
  /** The box and how it is drawn. */
  shown: Pick<IShownBox, 'box' | 'isSelected' | 'isLocked' | 'isChecked'>;
}

export type { IItemBoxProps };
