import type {
  YMapMarker,
  YMapClusterer,
  YMapDefaultMarker,
  clusterByGrid,
  YMapFeature
  // @ts-ignore
} from '@yandex/ymaps3-types';
import { IPoi } from '../map.types';
import { IPoint } from '../../../../ui/maps/yandex/markers/claster-marker/claster-matrker.types';
import { IHotelOptionCompact } from '../../types/hotel-option-compact.types';

export interface IHotelMarkers {
  components: {
    YMapDefaultMarker: YMapDefaultMarker;
    YMapClusterer: YMapClusterer;
    YMapMarker: YMapMarker;
    clusterByGrid: clusterByGrid;
    YMapFeature: YMapFeature;
  };
  hotelList: IHotelOptionCompact[];
  handleHotelClick: (hotel: IHotelOptionCompact) => void;
  poisList: IPoi[];
  handleCustomerPoiClick: (poi: IPoi) => void;
  handleChangeMapLocation: (points: IPoint[]) => void;
  color: string;
}
