import React, { FC, memo, ReactNode, useMemo } from 'react';
import { useIsValidImage } from '../../../../../../shared/lib/hooks';
import { ImapHotelInfo } from './mapHotelInfo.types';
import { Stars } from '../../../../ui/stars';
import Rating from '../../../../ui/rating';
import { TariffsList } from '../../../../../../shared/entities/tariffs-list';
import { getHotelTariffInfo } from '../../hotel.utils';
import './mapHotelInfo.scss';
import HotelNoPhotoImage from '../../common/hotel-no-photo-image/hotel-no-photo.image';
import PhotoList from '../../common/photo-list/photo-list';
import Spinner from '../../../../ui/spinner';

const MapHotelInfo: FC<ImapHotelInfo> = ({
  stars,
  name,
  rating,
  tariffs,
  image,
  imageLoading
}) => {
  const { travelPolicyCompliant, isCorporateTariff } = tariffs || {};
  // @ts-ignore
  const tariffInfoArr = getHotelTariffInfo({
    travelPolicyCompliant,
    isCorporateTariff
  });
  const { isValidImage } = useIsValidImage(image?.uri);

  const noValidImage: ReactNode = useMemo(() => {
    return imageLoading ? (
      <Spinner width={50} height={50} />
    ) : (
      <HotelNoPhotoImage />
    );
  }, [imageLoading]);

  return (
    <div className="map-hotel-info__container">
      <div className="map-hotel-info__photo-container">
        {isValidImage && image?.uri ? (
          <PhotoList
            hotelName={name}
            photoWidth="100%"
            containerHeight="100%"
            type="row"
            photoList={[image?.uri]}
          />
        ) : (
          noValidImage
        )}
      </div>
      <div className="map-hotel-info__text-container">
        <Stars countStar={stars} />
        <div className="map-hotel-info__title">{name}</div>
        <div className="map-hotel-info__badges-container">
          <div className="map-hotel-info__tariffs">
            <TariffsList tarriffsArray={tariffInfoArr} type="hotel-card" />
          </div>
          {rating && rating > 0 && <Rating rating={rating} hasStar={false} />}
        </div>
      </div>
    </div>
  );
};
export default memo(MapHotelInfo);
