import React, { useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import Map from '../../map';
import './Map.mobile.scss';
import { Button } from '../../../../../../../shared/ui/button';
import {
  changeMapFullscreen,
  changeShowAllHotels
} from '../../../api/hotel.reducer';
import { postSearchHotelSearchIdOptions } from '../../../api/methods/search-hotel-searchId-options.post';
import { ListUlIcon } from '../../../../../ui/icons/list-ul.icon';

function MapMobile() {
  //region STORE
  const dispatch = useDispatch();
  //#endregion

  //#region LOC
  const { t } = useTranslation();
  //#endregion

  const handleShowAllHotelsClick = useCallback(() => {
    dispatch(changeShowAllHotels(true));
    dispatch(
      postSearchHotelSearchIdOptions({
        searchBlock: 'rest'
      })
    );
  }, []);

  function handleHideMap() {
    dispatch(changeMapFullscreen(false));
  }

  return (
    <div className="map-hotel-mobile-container">
      <div className="map-hotel-mobile-container__navigation-bar">
        <Button size="small" color="white" onClick={handleShowAllHotelsClick}>
          {t('hotel:ShowAllHotels')}
        </Button>
        <Button size="small" color="white" onClick={handleHideMap}>
          <ListUlIcon className="icon-darkGrey" />
          {t('common:List')}
        </Button>
      </div>
      <Map />
    </div>
  );
}

export { MapMobile };
