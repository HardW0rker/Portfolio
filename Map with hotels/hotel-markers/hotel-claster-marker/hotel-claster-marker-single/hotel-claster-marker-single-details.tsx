import React, {
  FC,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { IHotelClasterMarkerSingleDetails } from '../hotel-claster-matrker.types';
import MapHotelInfo from '../../../map-hotel-info/mapHotelInfo';
import { Button } from '../../../../../../../../shared/ui/button/ui/button';
import { ArrowLeftIcon, ArrowRight } from '../../../../../../ui/icons';
import { MapCountPointerIcon } from '../../../../../../ui/icons/hotel';
import { IHotelOptionCompact } from '../../../../types/hotel-option-compact.types';
import { ITariffsHotelPopup } from '../../../map-hotel-info/mapHotelInfo.types';

const HotelClasterMarkerSingleDetails: FC<IHotelClasterMarkerSingleDetails> = ({
  components,
  coordinates,
  count,
  clasterPoints,
  handleClose
}) => {
  const { YMapMarker } = components;
  const [activeCount, setActiveCount] = useState<number>(1);
  const markerRef: React.RefObject<HTMLDivElement> =
    useRef<HTMLDivElement>(null);

  const countText: string = useMemo(() => {
    return `${activeCount} / ${count}`;
  }, [activeCount, count]);

  const handleChangeActive = useCallback(
    (
      e: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement, MouseEvent>,
      value: -1 | 1
    ): void => {
      e.stopPropagation();
      if (activeCount + value >= 1 && activeCount + value <= count) {
        setActiveCount(activeCount + value);
      } else if (activeCount + value < 1) {
        setActiveCount(count);
      } else {
        setActiveCount(1);
      }
    },
    [activeCount, count]
  );

  const hotel: IHotelOptionCompact = useMemo(() => {
    return clasterPoints[activeCount - 1].hotel;
  }, [clasterPoints, activeCount]);

  useEffect(() => {
    function handleClickOutside({ target }: MouseEvent): void {
      if (markerRef.current && !markerRef.current.contains(target as Node)) {
        handleClose();
      }
    }
    document.addEventListener('mouseup', handleClickOutside);
    return () => {
      document.removeEventListener('mouseup', handleClickOutside);
    };
  }, []);

  const tariffs: ITariffsHotelPopup = useMemo(() => {
    return {
      travelPolicyCompliant: hotel.travelPolicyCompliant,
      isCorporateTariff: hotel.isCorporateTariff
    };
  }, [hotel.travelPolicyCompliant, hotel.isCorporateTariff]);

  return (
    <YMapMarker coordinates={coordinates} zIndex={4}>
      <div className="clasterMarkerSingle" ref={markerRef}>
        <div className="clasterMarkerSingle__popup">
          <MapHotelInfo
            stars={hotel.stars}
            name={hotel.name}
            rating={hotel?.aeroclubRating}
            tariffs={tariffs}
          />
        </div>
        <div className="clasterMarkerSingle__container">
          <div className="clasterMarkerSingle__details-content">
            <Button
              border={false}
              extraClass="clasterMarkerSingle__details-content-button"
              onClick={(
                e: React.MouseEvent<
                  HTMLButtonElement | HTMLAnchorElement,
                  MouseEvent
                >
              ) => handleChangeActive(e, -1)}
            >
              <ArrowLeftIcon className="icon-white" />
            </Button>
            {countText}
            <Button
              border={false}
              extraClass="clasterMarkerSingle__details-content-button"
              onClick={(
                e: React.MouseEvent<
                  HTMLButtonElement | HTMLAnchorElement,
                  MouseEvent
                >
              ) => handleChangeActive(e, 1)}
            >
              <ArrowRight className="icon-white" />
            </Button>
          </div>
          <MapCountPointerIcon className="icon-accent icon-accent_stroke" />
        </div>
      </div>
    </YMapMarker>
  );
};
export default memo(HotelClasterMarkerSingleDetails);
