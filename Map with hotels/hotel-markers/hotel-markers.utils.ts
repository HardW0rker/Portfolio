import { IMoney } from '../../../../../../shared/lib/types';
import classNames from 'classnames';
import { THotelBlockType } from '../../types/hotel-option.types';

export function getPrice(
  minPrice?: IMoney,
  isPriceOnRequest?: boolean,
  // @ts-ignore
  getAmount: (currencyCode: string, amount: number) => string,
  // @ts-ignore
  t: (args: string) => string
): string {
  return minPrice?.amount && minPrice?.currencyCode
    ? `${getAmount(minPrice?.currencyCode, minPrice?.amount)}`
    : isPriceOnRequest
      ? t('OnRequest')
      : '0';
}

export function getContainerClasses(
  blockType?: THotelBlockType,
  isPopupVisible?: boolean
): string {
  return classNames({
    priceMarker__container: true,
    priceMarker__container__popupVisible: isPopupVisible,
    quickBookingColors: blockType === 'quickBooking',
    quickBookingColors__popupVisible:
      blockType === 'quickBooking' && isPopupVisible,
    risksColors: blockType === 'risks',
    risksColors__popupVisible: blockType === 'risks' && isPopupVisible
  });
}
