import * as turf from '@turf/turf';
import {
  Dispatch,
  SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { IAddress, ICoordinates, ICustomerPoi, IMoney } from '../../../../../shared/lib/types';
import { useCustomDebounceSearch } from '../../../../../shared/lib/hooks/useCustomDebounceSearch.hook';
import { postSearchHotelOptionsCompact } from '../api/methods/search-hotel-options-compact.post';
import { getSearchPois } from '../api/methods/search-pois.get';
import {
  getDefaultCity,
  getMapSettings,
  moduleName as servicesModule
} from '../../common/services.reducer';
import { IHotelInformationMap, IPoi } from './map.types';
import { IHotelOption, ITariff } from '../types/hotel-option.types';
import { IHotelOptionCompact } from '../types/hotel-option-compact.types';
import { getSearchHotelNearestLocations } from '../api/methods/search-hotel-nearest-locations.get';
import { handleHotelMapOptions } from '../hotel.utils';
import { IDefaultCity, IMapSettings } from '../../../../../shared/lib/types/common.types';
import { postSearchHotelSearchIdOptions } from '../api/methods/search-hotel-searchId-options.post';
import { changeMapParameters } from '../api/hotel.reducer';

export function getGeometryCircle(point: number[], circleRadius: number) {
  const { geometry } = turf?.circle(point, circleRadius, {
    units: 'kilometers'
  });
  return geometry.coordinates[0];
}

export function getBounds(coordinates: number[][]): number[][] {
  const xMin: number = Math.min(...coordinates.map(p => p[0]));
  const xMax: number = Math.max(...coordinates.map(p => p[0]));
  const yMin: number = Math.min(...coordinates.map(p => p[1]));
  const yMax: number = Math.max(...coordinates.map(p => p[1]));
  return [
    [xMin, yMin],
    [xMax, yMax]
  ];
}

export function useHandleChangeMapCenter({
  searchId,
  radius,
  point,
  requestedForProfileId,
  businessTripNumber,
  mapParams,
  hasShowAllHotels,
  hasUpdateIssue,
  chosenFilters,
  orderBy,
  isAllFiltersOpen
}: {
  searchId: string;
  radius: number;
  point: IHotelInformationMap | IPoi | null;
  requestedForProfileId?: number;
  businessTripNumber?: number;
  mapParams: {
    center: {
      longitude: number;
      latitude: number;
    } | null;
    bounds: [[number, number], [number, number]] | null;
  };
  hasShowAllHotels: boolean;
  hasUpdateIssue: boolean;
  chosenFilters: Record<string, any>;
  orderBy?: { name: string; code: string };
  isAllFiltersOpen: boolean;
}) {
  const mapParmsRef = useRef<{
    center: {
      longitude: number;
      latitude: number;
    };
    bounds: [[number, number], [number, number]];
  } | null>(null);

  const handleChangeCenterLocation = useCallback(
    (
      coordinates: { lat: number; lng: number },
      bounds: [[number, number], [number, number]] | undefined
    ) => {
      if (bounds && coordinates.lng && coordinates.lat) {
        mapParmsRef.current = {
          center: {
            longitude: coordinates.lng,
            latitude: coordinates.lat
          },
          bounds
        };
      }
    },
    [hasUpdateIssue, mapParmsRef]
  );

  const compactParams = useMemo(() => {
    return point
      ? {
          searchId,
          mapCenter: point.coordinates,
          radius: radius * 1000
        }
      : {
          searchId
        };
  }, [point, searchId, radius]);

  const searchIdOptionsParams = useMemo(() => {
    return hasUpdateIssue && mapParams.bounds
      ? {
          blockType: 'all',
          chosenFilters: {
            ...chosenFilters,
            mapArea: {
              leftDownPoint: {
                longitude: mapParams.bounds[0][0],
                latitude: mapParams.bounds[0][1]
              },
              rightUpPoint: {
                longitude: mapParams.bounds[1][0],
                latitude: mapParams.bounds[1][1]
              }
            }
          },
          orderBy
        }
      : null;
  }, [chosenFilters, orderBy, mapParams.bounds]);

  useCustomDebounceSearch(
    changeMapParameters,
    [mapParmsRef.current],
    300,
    [mapParmsRef.current],
    mapParmsRef.current
  );

  useCustomDebounceSearch(
    postSearchHotelSearchIdOptions,
    [hasUpdateIssue, mapParams.bounds],
    300,
    [searchIdOptionsParams],
    hasUpdateIssue && searchIdOptionsParams
  );

  useCustomDebounceSearch(
    getSearchPois,
    [mapParams.center, searchId, radius],
    300,
    [
      {
        latitude: mapParams.center?.latitude,
        longitude: mapParams.center?.longitude,
        requestedForProfileId,
        businessTripNumber,
        poiTypes: ['hotel']
      }
    ],
    mapParams.center
  );

  useCustomDebounceSearch(
    postSearchHotelOptionsCompact,
    [
      compactParams.searchId,
      compactParams?.mapCenter,
      compactParams?.radius,
      hasShowAllHotels,
      chosenFilters,
      isAllFiltersOpen
    ],
    300,
    [compactParams],
    ((point && point.coordinates && radius) || (!point && searchId)) &&
      !isAllFiltersOpen
  );

  return { handleChangeCenterLocation };
}

export function useMapInit({
  requestedForProfileId
}: {
  requestedForProfileId: number;
}): {
  defaultCityInit: [number, number];
  mapSettingsInit: IMapSettings | null;
} {
  const dispatch = useDispatch();
  const {
    defaultCity,
    mapSettings
  }: {
    defaultCity: IDefaultCity;
    mapSettings: IMapSettings;
  } = useSelector(
    // @ts-ignore
    state => state[servicesModule]
  );
  const [defaultCityInit, setDefaultCityInit] = useState<[number, number]>([
    37.616272, 55.758959
  ]);
  const [mapSettingsInit, setMapSettingsInit] = useState<IMapSettings | null>(
    null
  );
  useEffect(() => {
    if (!defaultCity && requestedForProfileId) {
      dispatch(
        getDefaultCity({
          profileId: requestedForProfileId
        })
      );
    }
    if (defaultCity) {
      setDefaultCityInit([
        defaultCity.geoLocation.longitude,
        defaultCity.geoLocation.latitude
      ]);
      dispatch(
        changeMapParameters({
          center: defaultCity.geoLocation,
          bounds: null
        })
      );
      if (!mapSettings && defaultCity.cityId) {
        dispatch(
          getMapSettings({
            cityId: defaultCity.cityId,
            serviceType: 'hotel'
          })
        );
      }
    }
    if (mapSettings) {
      setMapSettingsInit(mapSettings);
    }
  }, [requestedForProfileId, defaultCity, mapSettings]);
  return { defaultCityInit, mapSettingsInit };
}

export function getMinPriceInTariffs(tariffs: ITariff[]) {
  let minPrice: IMoney = { amount: 0, currencyCode: '' };
  tariffs.map((tariff: ITariff) => {
    if (
      tariff?.minPrice &&
      (minPrice?.amount === 0 || tariff?.minPrice.amount < minPrice?.amount)
    ) {
      minPrice = tariff.minPrice;
    }
  });
  return minPrice;
}

export function getTariffsParamsInTariffs(tariffs: ITariff[]): {
  onRequest: boolean;
  isCorporateTariff: boolean;
  minPrice: IMoney;
} {
  let onRequest = false;
  let minPrice: IMoney = { amount: 0, currencyCode: '' };
  let isCorporateTariff = false;
  tariffs.map((tariff: ITariff) => {
    // @ts-ignore
    if (tariff?.priceStatus === 'onRequest') {
      onRequest = true;
    }
    if (tariff?.isCorporateTariff) {
      isCorporateTariff = true;
    }
    if (
      tariff?.minPrice &&
      (minPrice?.amount === 0 || tariff?.minPrice.amount < minPrice?.amount)
    ) {
      minPrice = tariff.minPrice;
    }
  });
  return { onRequest, isCorporateTariff, minPrice };
}

export function changeIHotelInformationToHotelOptionCompact(
  hotelOptions: IHotelOption[]
): IHotelOptionCompact[] {
  // @ts-ignore
  return hotelOptions?.length
    ? hotelOptions?.map((option: IHotelOption) => {
        const { onRequest, isCorporateTariff, minPrice } =
          getTariffsParamsInTariffs(option.minTariffs);
        return {
          optionId: option.id,
          hotelId: option.hotel.id,
          name: option.hotel.name,
          minPrice,
          isPriceOnRequest: onRequest,
          stars: option.hotel.stars,
          aeroclubRating: option.hotel?.ratings?.aeroclubRating?.common,
          travelPolicyCompliant: option.minTariffs[0]?.travelPolicyCompliant,
          isCorporateTariff,
          coordinates: option.hotel.coordinates,
          blockType: option.blockType,
          tariffId: option.minTariffs[0].id
        };
      })
    : [];
}

export function getUniqueHotelList(
  list: IHotelOptionCompact[]
): IHotelOptionCompact[] {
  return list.filter(
    (option: IHotelOptionCompact, index: number, self: IHotelOptionCompact[]) =>
      index ===
      self.findIndex((t: IHotelOptionCompact) => t.hotelId === option.hotelId)
  );
}

export const useHandlePointChange = ({
  location,
  profileId,
  query,
  point,
  searchOpen
}: {
  location: ICoordinates | null;
  profileId: number;
  query?: string;
  point: IHotelInformationMap | IPoi | null;
  searchOpen: boolean;
}) => {
  const params = useMemo(() => {
    return point
      ? {
          location: point.coordinates,
          profileId
        }
      : {
          location,
          profileId,
          query
        };
  }, [point, location, profileId, query, searchOpen]);

  useCustomDebounceSearch(
    getSearchHotelNearestLocations,
    [params.location, params.profileId, params?.query, searchOpen],
    300,
    [params],
    (point && point.coordinates && !point?.hasCustomerPoi && profileId) ||
      (searchOpen && location && profileId)
  );
};

export const useHandlePointPositionChange = ({
  nearestLocations,
  setSearchValue,
  point
}: {
  nearestLocations:
    | {
        addresses?: IAddress[];
        customerPoi?: ICustomerPoi[];
      }
    | {};
  setSearchValue: Dispatch<SetStateAction<string | null>>;
  point: IHotelInformationMap | IPoi | null;
}) => {
  useMemo(() => {
    const options = handleHotelMapOptions(nearestLocations);
    if (options.length && point && !options[0].hasCustomerPoi) {
      setSearchValue(options[0].name);
    }
  }, [nearestLocations]);
};
