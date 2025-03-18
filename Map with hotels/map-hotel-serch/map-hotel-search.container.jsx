import React, { memo, useMemo } from 'react';
import { Slider } from '@mui/material';
import { useTranslation } from 'react-i18next';
import './map-hotel-search.styles.scss';
import MuiAutocomplete from '../../../../ui/mui-autocomplete/mui-autocomplete';
import { handleHotelMapOptions } from '../../hotel.utils';
import ZoomIcon from '../../../../ui/icons/zoom.icon';

const MapHotelSearchContainer = ({
  range,
  handleChangeSlider,
  searchValue,
  isSliderVisible,
  handleInputChange,
  locations,
  handleInputClear,
  onClose,
  onFocus,
  handleChange
}) => {
  const { t } = useTranslation('hotel');
  const mapOptions = useMemo(() => {
    return handleHotelMapOptions(locations);
  }, [locations]);
  return (
    <div className="map-hotel-search__container">
      <MuiAutocomplete
        autoFocus={false}
        value={searchValue || null}
        id="standard-basic"
        placeholder={t('PlaceOrAddress')}
        blurOnSelect={false}
        className="map-hotel-search__autocomplete"
        options={mapOptions}
        onInputChange={handleInputChange}
        onCloseIconClick={handleInputClear}
        onClose={onClose}
        onFocus={onFocus}
        onChange={handleChange}
        popupIcon={<ZoomIcon className="icon-darkGrey_stroke" />}
      />
      {isSliderVisible && (
        <div className="map-hotel-search__slider">
          <Slider
            value={range}
            onChange={handleChangeSlider}
            min={1}
            max={30}
            step={1}
            valueLabelDisplay="off"
          />
          <p> {`${range} ${t('common:km')}`}</p>
        </div>
      )}
    </div>
  );
};
export default memo(MapHotelSearchContainer);
