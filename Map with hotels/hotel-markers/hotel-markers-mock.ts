import type {
  LngLatBounds,
  LngLat
  // @ts-ignore
} from '@yandex/ymaps3-types';

// @ts-ignore
import type { Feature } from '@yandex/ymaps3-clusterer';
import { IHotelInformationMap } from '../map.types';

const seed = (s: number) => () => {
  s = Math.sin(s) * 10000;
  return s - Math.floor(s);
};

const rnd = seed(10000);

export const BOUNDS: LngLatBounds = [
  [30.2729, 59.9558],
  [30.4179, 59.9212]
];

const getRandomPointCoordinates = (bounds: LngLatBounds): LngLat => [
  bounds[0][0] + (bounds[1][0] - bounds[0][0]) * rnd(),
  bounds[1][1] + (bounds[0][1] - bounds[1][1]) * rnd()
];

// A function that creates an array with parameters for each clusterer random point
export const getRandomPoints = (
  count: number,
  bounds: LngLatBounds,
  hotel: IHotelInformationMap
): Feature[] => {
  return Array.from({ length: count }, (_, index) => ({
    type: 'Feature',
    id: index.toString(),
    geometry: { type: 'Point', coordinates: getRandomPointCoordinates(bounds) },
    hotel: {
      ...hotel,
      tariffs: [
        {
          ...hotel.tariffs[0],
          minPrice: {
            ...hotel.tariffs[0].minPrice,
            amount: Math.floor(Math.random() * (20000 - 2000 + 1)) + 2000
          }
        }
      ]
    }
  }));
};
