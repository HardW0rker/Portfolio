import React, {
  ChangeEvent,
  FC,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { moduleName as authModule } from '../../../../redux/auth.reducer';
import YandexPlaces from '../../../ui/maps/yandex/yandex-places';
import { Button } from '../../../../../shared/ui/button';
import { FullscreenIcon, Refresh2Icon } from '../../../ui/icons';
import { useWindowWidth } from '../../../../../shared/lib/hooks/useWindowWidth.hook';
import MapHotelSearchContainer from './map-hotel-serch/map-hotel-search.container';
import { IHotelMap, IPoi } from './map.types';
import HotelMarkers from './hotel-markers/hotel-markers';
import { moduleName as widgetServiceSearchModule } from '../../common/widget-service-search/widget-service-search.reducer';
import {
  changeIHotelInformationToHotelOptionCompact,
  getUniqueHotelList,
  useHandleChangeMapCenter,
  useHandlePointChange,
  useHandlePointPositionChange,
  useMapInit
} from './map.utils';
import { moduleName as generalInfoModule } from '../../../../redux/general-information.reducer';
import {
  changeHasUpdateIssue,
  changeShowAllHotels,
  moduleName as hotelModule
} from '../api/hotel.reducer';
import { moduleName as searchIdModule } from '../../../../../shared/lib/hooks/searchId/searchId.reducer';
import { IPoint } from '../../../ui/maps/yandex/markers/claster-marker/claster-matrker.types';
import { IHotelOptionCompact } from '../types/hotel-option-compact.types';
import { IMapSettings } from '../../../../../shared/lib/types/common.types';
import { postSearchHotelSearchIdOptions } from '../api/methods/search-hotel-searchId-options.post';
import { moduleName as serviceFiltersModule } from '../../common/service-filters/service-filters.reducer';
import {
  moduleName as serviceModule,
  setServiceModal
} from '../../common/services.reducer';
import { getSearchHotelOption } from '../api/methods/search-hotel-option-get';
import { useScrollPosition } from '../../../../../shared/lib/hooks/useScrollPosition.hook';

const Map: FC<IHotelMap> = ({ componentsProps }) => {
  const { searchId } = useSelector(
    // @ts-ignore
    state => state[widgetServiceSearchModule]
  );
  // @ts-ignore
  const { serviceModal } = useSelector(state => state[serviceModule]);
  // @ts-ignore
  const { companiesStyles } = useSelector(state => state[authModule]);
  const { chosenTraveler } = useSelector(
    // @ts-ignore
    state => state[widgetServiceSearchModule]
  );
  const { chosenFilters, ticketSorting } = useSelector(
    // @ts-ignore
    state => state[serviceFiltersModule]
  );
  const {
    businessTripNumber
    // @ts-ignore
  } = useSelector(state => state[generalInfoModule]);
  const {
    hotelLocationInfo,
    quickBookingSection,
    risksSection,
    compactOptions,
    nearestLocations,
    mapFullscreen,
    hasShowAllHotels,
    hasUpdateIssue,
    mapParams
    // @ts-ignore
  } = useSelector(state => state[hotelModule]);

  const {
    searchIdFormFieldsValues
    // @ts-ignore
  } = useSelector(state => state[searchIdModule]);

  const width: number = useWindowWidth();
  const dispatch = useDispatch();
  const scrollPosition = useScrollPosition();
  const desktop: boolean = width > 980;
  const { fullscreenButton } = componentsProps || {};
  const { onClick = () => {} } = fullscreenButton || {};
  const { t } = useTranslation('hotel');
  const [range, setRange] = useState<number>(3);
  const [point, setPoint] = useState<IPoi | null>(null);
  const [searchValue, setSearchValue] = useState<string | null>(null);
  const [mapBounds, setMapBounds] = useState<IPoint[]>([]);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);

  // получаем город по умолчанию пользователя и параметры карты
  const {
    defaultCityInit,
    mapSettingsInit
  }: {
    defaultCityInit: [number, number];
    mapSettingsInit: IMapSettings | null;
  } = useMapInit({
    requestedForProfileId: chosenTraveler.id
  });

  // Изменения Point при выборе из списка
  const handleCustomerPoisClick = useCallback((poi: IPoi) => {
    setSearchValue(poi.name || null);
    setPoint({ ...poi, hasCustomerPoi: true });
  }, []);

  // При выборе корпоративной точки в постфильтрах, выделяем её на карте
  useEffect(() => {
    if (!serviceModal?.allFilters) {
      if (chosenFilters?.nearestLocation) {
        const { id, coordinates, radius, name } = chosenFilters.nearestLocation;
        setRange(radius ? radius / 1000 : 3);
        setSearchValue(name);
        setPoint({ id, coordinates, name, hasCustomerPoi: true });
      } else {
        //При очиске постфильтра убираем выделение с точки
        setRange(3);
        handleInputClear();
      }
    }
  }, [chosenFilters, serviceModal?.allFilters]);

  // Получение списка опций при изменении searchValue или позиции точки
  useHandlePointChange({
    location: mapParams?.center,
    profileId: chosenTraveler.id,
    query: searchValue || undefined,
    point,
    searchOpen
  });

  // Изменения значения SearchValue при перемещении точки
  useHandlePointPositionChange({
    nearestLocations,
    setSearchValue,
    point
  });

  const handleHotelClick = useCallback(
    (hotel: IHotelOptionCompact) => {
      dispatch(
        getSearchHotelOption({
          searchId,
          optionId: hotel.optionId,
          tariffId: hotel.tariffId,
          additionalAction: hotelOption => {
            if (hotelOption) {
              const modalType =
                hotelOption.hotel.category?.name === 'Квартира'
                  ? 'flatInformation'
                  : 'hotelInformation';
              dispatch(setServiceModal({ [modalType]: 'tariff' }));
            }
          }
        })
      );
    },
    [searchId]
  );

  const handleShowAllHotelsClick = useCallback(() => {
    dispatch(changeShowAllHotels(true));
    dispatch(
      postSearchHotelSearchIdOptions({
        searchBlock: 'rest'
      })
    );
  }, []);

  const handleUpdateIssueClick = useCallback(() => {
    dispatch(changeHasUpdateIssue(!hasUpdateIssue));
  }, [hasUpdateIssue]);

  // Изменения range при изменении слайдера
  const handleChangeSlider = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const value: number = Number(e.target.value);
    setRange(value);
  }, []);

  const handleInputChange = useCallback((value: string) => {
    setSearchValue(value);
  }, []);

  // Очистка точки и SearchValue при нажатии крестика в списке
  const handleInputClear = useCallback(() => {
    setSearchValue('');
    setPoint(null);
  }, []);

  const handleInputClose = useCallback(() => {
    setSearchOpen(false);
  }, []);

  const handleInputOpen = useCallback(() => {
    setSearchOpen(true);
  }, []);

  // Изменение точки при выборе из списка
  const handleChange = useCallback((value: IPoi) => {
    setPoint(value);
  }, []);

  // Изменение позиции точки при перемещении
  const handleChangePointLocation = useCallback(
    (value: Array<number>) => {
      if (point) {
        // @ts-ignore
        setPoint(prev => ({
          ...prev,
          coordinates: {
            latitude: value[1].toString(),
            longitude: value[0].toString()
          }
        }));
      }
    },
    [point]
  );

  // Устаналивает границы карты при выборе точки
  const handleChangeMapLocation = useCallback((points: IPoint[]) => {
    setMapBounds(points);
  }, []);

  // устанавливаем город поиска
  const cityLocation: [number, number] | null = useMemo(() => {
    if (!searchIdFormFieldsValues?.to?.coordinates) return null;
    handleInputClear();
    return [
      searchIdFormFieldsValues.to.coordinates.longitude,
      searchIdFormFieldsValues.to.coordinates.latitude
    ];
  }, [searchIdFormFieldsValues]);

  const companyColor = companiesStyles.brandRules.mainColorHex;

  // список poi
  const poisList: IPoi[] = useMemo(() => {
    const { airports, railwayStations, customerPois } = hotelLocationInfo;
    return [...airports, ...railwayStations, ...customerPois];
  }, [hotelLocationInfo]);

  // Список отелей
  const hotelList: IHotelOptionCompact[] = useMemo(() => {
    const quickBookingCompact: IHotelOptionCompact[] =
      changeIHotelInformationToHotelOptionCompact(quickBookingSection.options);
    const risksCompact: IHotelOptionCompact[] =
      changeIHotelInformationToHotelOptionCompact(risksSection.options);
    const list: IHotelOptionCompact[] = hasShowAllHotels
      ? [...compactOptions]
      : [...quickBookingCompact, ...risksCompact];
    // Убирает дубли
    return getUniqueHotelList(list);
  }, [quickBookingSection, risksSection, compactOptions, hasShowAllHotels]);

  // евенты при изменении положения карты (получение poi и метод compact)
  const { handleChangeCenterLocation } = useHandleChangeMapCenter({
    searchId,
    point,
    radius: range,
    requestedForProfileId: chosenTraveler.id,
    businessTripNumber,
    mapParams,
    hasShowAllHotels,
    hasUpdateIssue,
    chosenFilters,
    isAllFiltersOpen: serviceModal?.allFilters,
    orderBy: ticketSorting
  });

  return (
    <div className="map-hotel-container">
      {desktop && (
        <div className="map-hotel-container__top">
          <Button onClick={onClick} icon color="white" size="medium">
            <FullscreenIcon />
          </Button>
          <MapHotelSearchContainer
            searchValue={searchValue}
            handleInputClear={handleInputClear}
            handleInputChange={handleInputChange}
            range={range}
            locations={nearestLocations}
            handleChangeSlider={handleChangeSlider}
            handleChange={handleChange}
            isSliderVisible={point !== null}
            onClose={handleInputClose}
            onFocus={handleInputOpen}
          />
        </div>
      )}
      <YandexPlaces
        marker={{
          point,
          isPointDraggable: !point?.hasCustomerPoi,
          handleChangePointLocation,
          hasCircle: true,
          circle: {
            color: companyColor,
            radius: range
          }
        }}
        defaultCity={defaultCityInit}
        cityLocation={cityLocation}
        mapBounds={mapBounds}
        handleChangePointLocation={handleChangePointLocation}
        handleChangeCenterLocation={handleChangeCenterLocation}
      >
        {/*@ts-ignore*/}
        <HotelMarkers
          handleChangeMapLocation={handleChangeMapLocation}
          color={companyColor}
          hotelList={hotelList}
          poisList={poisList}
          handleHotelClick={handleHotelClick}
          handleCustomerPoiClick={handleCustomerPoisClick}
        />
      </YandexPlaces>

      {desktop && (
        <div
          className="map-hotel-container__bottom"
          style={{
            bottom: scrollPosition < 150 ? `${175 - scrollPosition}px` : '8px'
          }}
        >
          <Button
            onClick={handleUpdateIssueClick}
            icon
            color={hasUpdateIssue ? 'lightGreySelected' : 'white'}
            size="small"
            extraClass="button-show-all-hotels"
          >
            <Refresh2Icon className="icon-grey" />
            {mapFullscreen && t('UpdateIssue')}
          </Button>
          <Button
            onClick={handleShowAllHotelsClick}
            icon
            color={hasShowAllHotels ? 'lightGreySelected' : 'white'}
            size="small"
            extraClass="button-show-all-hotels"
          >
            {t('ShowAllHotels')}
          </Button>
        </div>
      )}
    </div>
  );
};

export default memo(Map);
