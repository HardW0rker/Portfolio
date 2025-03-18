import React, {
  FC,
  memo,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState
} from 'react';
// @ts-ignore
import type { LngLat } from '@yandex/ymaps3-types';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import PriceMarker from '../../../../ui/maps/yandex/markers/price-marker/price-marker';
import { IHotelMarkers } from './hotel-markers.types';
import { getCoordinates } from '../../../transfer/maps/maps.utils';
import MapHotelInfo from '../map-hotel-info/mapHotelInfo';
import PointMarker from '../../../../ui/maps/yandex/markers/point-marker/point-marker';
import { MarkerIcon } from '../../../../ui/icons/hotel';
import ClasterMarkers from '../../../../ui/maps/yandex/сluster/claster';
import { IClasterPoint } from '../../../../ui/maps/yandex/сluster/claster.types';
import HotelClasterMarker from './hotel-claster-marker/hotel-claster-marker';
import { IHotelOptionCompact } from '../../types/hotel-option-compact.types';
import { getContainerClasses, getPrice } from './hotel-markers.utils';
import { ITariffsHotelPopup } from '../map-hotel-info/mapHotelInfo.types';
import useGetCurrencyAmount from '../../../../../../shared/lib/hooks/useGetCurrencyAmount.hook';
import { getHotelMainImage } from '../../api/methods/hotels-main-image.get';
import { moduleName as hotelModule } from '../../api/hotel.reducer';
import { IHotelReducerState } from '../../api/hotel.reducer.types';
import { RootState } from '../../../../../redux/root.reducer';
import ModalMobile from '../../../../ui/modal/modal-mobile/modal-mobile';
import { useWindowWidth } from '../../../../../../shared/lib/hooks/useWindowWidth.hook';

const HotelMarkers: FC<IHotelMarkers> = ({
  components,
  hotelList,
  handleHotelClick,
  poisList,
  handleCustomerPoiClick,
  handleChangeMapLocation,
  color
}) => {
  //#region WIDTH
  const width = useWindowWidth();
  const mobile = width < 981;
  //#region AMOUNT
  const { getAmount } = useGetCurrencyAmount();
  //#endregion

  //#region LOCALIZATION
  const { t } = useTranslation('hotel');
  //#endregion

  //#region STORE
  const dispatch = useDispatch();

  const { hotelHoverId, hotelMainImage } = useSelector(
    (state: RootState) => state[hotelModule] as IHotelReducerState
  );
  //#endregion

  //#region STATE
  const [hotelRenderList, setHotelRenderList] = useState<IHotelOptionCompact[]>(
    []
  );
  const [popupId, setPopupId] = useState<number | null>(null);
  //#endregion

  //#region LIST FOR RENDER
  useEffect(() => {
    const hotelListWithImagesParams = hotelList.map(item => ({
      ...item,
      imageLoading: true,
      image: undefined
    }));
    setHotelRenderList(hotelListWithImagesParams);
  }, [hotelList]);

  useEffect(() => {
    if (hotelMainImage && popupId) {
      setHotelRenderList(prevState =>
        prevState.map(item => {
          if (item.hotelId !== popupId || item.image) return item;
          return { ...item, image: hotelMainImage, imageLoading: false };
        })
      );
    }
  }, [hotelMainImage]);
  //#endregion

  //#region POPUP
  function handleChangePopup(hotelId: number | null) {
    const selectedHotelImage = hotelRenderList.find(
      item => item.hotelId === hotelId
    )?.image;
    if (popupId !== hotelId) {
      setPopupId(hotelId);
      if (!selectedHotelImage && hotelId) {
        dispatch(getHotelMainImage({ hotelId }));
      }
    }
  }

  useEffect(() => {
    if (hotelHoverId) handleChangePopup(hotelHoverId);
  }, [hotelHoverId]);
  //#endregion

  //#region VALUES FOR RENDER
  const {
    mapHotelList,
    hoveredHotel
  }: { mapHotelList: IClasterPoint[]; hoveredHotel: IClasterPoint } =
    useMemo(() => {
      const clasterPoints: IClasterPoint[] = hotelRenderList.map(
        // @ts-ignore
        (hotel: IHotelOptionCompact) => ({
          type: 'Feature',
          id: hotel.hotelId.toString(),
          geometry: {
            type: 'Point',
            coordinates: [
              Number(hotel?.coordinates?.longitude),
              Number(hotel?.coordinates?.latitude)
            ]
          },
          hotel
        })
      );
      // eslint-disable-next-line no-shadow
      const mapHotelList: IClasterPoint[] = clasterPoints.filter(
        (hotel: IClasterPoint) => Number(hotel.id) !== hotelHoverId
      );
      // eslint-disable-next-line no-shadow
      const hoveredHotel: IClasterPoint = clasterPoints.filter(
        (hotel: IClasterPoint) => Number(hotel.id) === hotelHoverId
      )[0];
      return { mapHotelList, hoveredHotel };
    }, [hotelRenderList, hotelHoverId]);
  //#endregion

  //#region COMPONENTS
  const hotelPopup = useCallback(
    (hotel: IHotelOptionCompact, isVisible: boolean) => {
      const tariffs: ITariffsHotelPopup = {
        travelPolicyCompliant: hotel.travelPolicyCompliant,
        isCorporateTariff: hotel.isCorporateTariff
      };
      return (
        <>
          {mobile ? (
            //@ts-ignore
            <ModalMobile
              height={120}
              title=""
              setOpen={() => {
                setPopupId(null);
              }}
              open={isVisible}
            >
              <div style={{ padding: 4 }}>
                <MapHotelInfo
                  image={hotel.image}
                  imageLoading={hotel.imageLoading}
                  stars={hotel.stars}
                  name={hotel.name}
                  rating={hotel?.aeroclubRating}
                  tariffs={tariffs}
                />
              </div>
            </ModalMobile>
          ) : (
            <MapHotelInfo
              image={hotel.image}
              imageLoading={hotel.imageLoading}
              stars={hotel.stars}
              name={hotel.name}
              rating={hotel?.aeroclubRating}
              tariffs={tariffs}
            />
          )}
        </>
      );
    },
    [hotelList]
  );

  // Единичный маркер
  // eslint-disable-next-line no-unused-vars
  const marker: (clasterPoint: IClasterPoint) => ReactNode = useCallback(
    (clasterPoint: IClasterPoint) => {
      const { hotel } = clasterPoint;
      const { minPrice, isPriceOnRequest, blockType } = hotel;
      const price: string = getPrice(minPrice, isPriceOnRequest, getAmount, t);
      const containerClasses: string = getContainerClasses(
        blockType,
        hotel.hotelId === hotelHoverId
      );
      return (
        <PriceMarker
          components={components}
          containerClasses={containerClasses}
          key={hotel.hotelId}
          coordinates={clasterPoint.geometry.coordinates}
          price={price}
          popup={hotelPopup(hotel, hotel.hotelId === popupId)}
          isPopupVisible={hotel.hotelId === hotelHoverId}
          zIndex={hotel.hotelId === popupId ? 1 : 0}
          hendleMouseEnter={() => handleChangePopup(hotel.hotelId)}
          hendleMouseLeave={() => handleChangePopup(null)}
          handlePlaseMarkerClick={() => handleHotelClick(hotel)}
        />
      );
    },
    [hotelList, popupId, hotelHoverId]
  );

  // Маркер кластера
  const clasterMarker: (
    // eslint-disable-next-line no-unused-vars
    coordinates: LngLat,
    // eslint-disable-next-line no-unused-vars
    clasterPoints: IClasterPoint[]
  ) => ReactNode = useCallback(
    (coordinates: LngLat, clasterPoints: IClasterPoint[]) => {
      return (
        <HotelClasterMarker
          components={components}
          coordinates={coordinates}
          count={clasterPoints.length}
          clasterPoints={clasterPoints}
          color={color}
          handleChangeMapLocation={handleChangeMapLocation}
        />
      );
    },
    [hotelList]
  );
  //#endregion

  return (
    <>
      {poisList?.map((poi: any) => (
        <PointMarker
          components={components}
          key={poi.id}
          // @ts-ignore
          coordinates={getCoordinates(poi)}
          icon={<MarkerIcon className="icon-blue" />}
          popup={poi.name}
          zIndex={poi.id === popupId ? 1 : 0}
          hendleMouseEnter={() => handleChangePopup(poi.id)}
          hendleMouseLeave={() => handleChangePopup(null)}
          handlePointMarkerClick={() => handleCustomerPoiClick(poi)}
        />
      ))}
      <ClasterMarkers
        components={components}
        points={mapHotelList}
        marker={marker}
        clasterMarker={clasterMarker}
      />
      {hoveredHotel && marker(hoveredHotel)}
    </>
  );
};
export default memo(HotelMarkers);
