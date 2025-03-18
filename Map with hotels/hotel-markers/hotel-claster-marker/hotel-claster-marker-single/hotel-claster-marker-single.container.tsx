import React, { FC, memo, useCallback, useState } from 'react';
import { IHotelClasterMarkerSingle } from '../hotel-claster-matrker.types';
import HotelClasterMarkerSingleDetails from './hotel-claster-marker-single-details';
import HotelClasterMarkerSingleBage from './hotel-claster-marker-single-badge';
import '../hotel-claster-marker.scss';

const HotelClasterMarkerSingleContainer: FC<IHotelClasterMarkerSingle> = ({
  components,
  coordinates,
  count,
  clasterPoints
}) => {
  const [openDetails, setOpenDetails] = useState<boolean>(false);

  const handleSingleBadgeClick = useCallback(
    (value: boolean) => {
      setOpenDetails(value);
    },
    [openDetails]
  );

  return (
    <>
      {openDetails ? (
        <HotelClasterMarkerSingleDetails
          clasterPoints={clasterPoints}
          coordinates={coordinates}
          components={components}
          count={count}
          handleClose={() => handleSingleBadgeClick(false)}
        />
      ) : (
        <HotelClasterMarkerSingleBage
          coordinates={coordinates}
          components={components}
          clasterPoints={clasterPoints}
          count={count}
          handleClick={() => handleSingleBadgeClick(true)}
        />
      )}
    </>
  );
};
export default memo(HotelClasterMarkerSingleContainer);
