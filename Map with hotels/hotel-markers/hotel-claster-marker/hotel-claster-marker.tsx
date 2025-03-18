import React, { FC, memo, useMemo } from 'react';
import { IHotelClasterMarker } from './hotel-claster-matrker.types';
import ClasterMarker from '../../../../../ui/maps/yandex/markers/claster-marker/claster-marker';
import HotelClasterMarkerSingleContainer from './hotel-claster-marker-single/hotel-claster-marker-single.container';
import { getIsSingleClaster } from './hotel-claster-marker.utils';

const HotelClasterMarker: FC<IHotelClasterMarker> = ({
  components,
  coordinates,
  count,
  color,
  clasterPoints,
  handleChangeMapLocation
}) => {
  const isSingleClaster: boolean | 0 = useMemo(() => {
    return getIsSingleClaster(clasterPoints);
  }, [clasterPoints]);
  return (
    <>
      {isSingleClaster ? (
        <HotelClasterMarkerSingleContainer
          components={components}
          coordinates={coordinates}
          count={count}
          clasterPoints={clasterPoints}
        />
      ) : (
        <ClasterMarker
          components={components}
          coordinates={coordinates}
          count={count}
          color={color}
          clasterPoints={clasterPoints}
          handleChangeMapLocation={handleChangeMapLocation}
        />
      )}
    </>
  );
};
export default memo(HotelClasterMarker);
