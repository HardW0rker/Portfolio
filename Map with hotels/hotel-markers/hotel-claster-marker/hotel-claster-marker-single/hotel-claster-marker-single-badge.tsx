import React, { FC, memo, useMemo } from 'react';
import { IMoney } from '../../../../../../../../shared/lib/types';
import { useTranslation } from 'react-i18next';
import { IHotelClasterMarkerSingleBage } from '../hotel-claster-matrker.types';
import {
  getSingleBagePrice,
  sortMinPrice
} from '../hotel-claster-marker.utils';
import { MapCountPointerIcon } from '../../../../../../ui/icons/hotel';
import YandexWrapper from '../../../../../../ui/maps/yandex/yandex.wrapper';
import { getPrice } from '../../hotel-markers.utils';
import useGetCurrencyAmount from '../../../../../../../../shared/lib/hooks/useGetCurrencyAmount.hook';

const HotelClasterMarkerSingleBadge: FC<IHotelClasterMarkerSingleBage> = ({
  components,
  coordinates,
  count,
  clasterPoints,
  handleClick
}) => {
  const { YMapMarker } = components;
  const { t } = useTranslation('hotel');
  const { getAmount } = useGetCurrencyAmount();
  const {
    minPrice,
    isPriceOnRequest
  }: { minPrice: IMoney | undefined; isPriceOnRequest: boolean } =
    useMemo(() => {
      return sortMinPrice(clasterPoints);
    }, [clasterPoints]);

  const priceText: string = useMemo(() => {
    return getSingleBagePrice({
      count,
      isPriceOnRequest,
      minPrice,
      getAmount,
      t
    });
  }, [count, isPriceOnRequest, minPrice, t]);

  return (
    <>
      <YMapMarker coordinates={coordinates}>
        <div className="clasterMarkerSingle" onClick={handleClick}>
          <div className="clasterMarkerSingle__container">
            {priceText}
            <MapCountPointerIcon className="icon-accent icon-accent_stroke" />
          </div>
        </div>
      </YMapMarker>
    </>
  );
};
export default memo(HotelClasterMarkerSingleBadge);
