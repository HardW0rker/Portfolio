import type {
  YMapMarker,
  YMapClusterer,
  YMapDefaultMarker,
  clusterByGrid,
  YMapFeature
  // @ts-ignore
} from '@yandex/ymaps3-types';
import { IClasterPoint } from '../../../../../ui/maps/yandex/сluster/claster.types';
import { IPoint } from '../../../../../ui/maps/yandex/markers/claster-marker/claster-matrker.types';

export interface IHotelClasterMarker {
  components: {
    YMapDefaultMarker: YMapDefaultMarker;
    YMapClusterer: YMapClusterer;
    YMapMarker: YMapMarker;
    clusterByGrid: clusterByGrid;
    YMapFeature: YMapFeature;
  };
  coordinates: IPoint;
  count: number;
  color: string;
  clasterPoints: IClasterPoint[];
  handleChangeMapLocation: (points: IPoint[]) => void;
}

export interface IHotelClasterMarkerSingle {
  components: {
    YMapDefaultMarker: YMapDefaultMarker;
    YMapClusterer: YMapClusterer;
    YMapMarker: YMapMarker;
    clusterByGrid: clusterByGrid;
    YMapFeature: YMapFeature;
  };
  coordinates: IPoint;
  count: number;
  clasterPoints: IClasterPoint[];
}

export interface IHotelClasterMarkerSingleBage
  extends IHotelClasterMarkerSingle {
  handleClick: () => void;
}

export interface IHotelClasterMarkerSingleDetails
  extends IHotelClasterMarkerSingle {
  handleClose: () => void;
}
