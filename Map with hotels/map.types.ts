import { IHotelInformation, ITariff } from '../types/hotel-option.types';
import { ICoordinates } from '../../../../../shared/lib/types';

export interface IPoi {
  id?: number;
  name?: string;
  coordinates: ICoordinates;
  hasCustomerPoi?: boolean;
}

export interface IHotelMap {
  componentsProps?: {
    fullscreenButton: {
      onClick: () => void;
    };
  };
}
export interface IHotelInformationMap extends IHotelInformation {
  tariffs: ITariff[];
  hasCustomerPoi?: boolean;
}
