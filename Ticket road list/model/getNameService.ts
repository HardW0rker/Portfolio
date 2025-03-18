import { useTranslation } from 'react-i18next';

import { TServiceType } from '@types';

export const getNameService = (type: TServiceType) => {
  const { t } = useTranslation('business-trip');
  switch (type) {
    case 'hotel':
      return t('hotel:Hotel');
    case 'transfer':
      return t('transfer:Transfer');
    case 'avia':
      return t('airFlight');
    case 'rail':
      return t('rail:Rail');
    case 'vip':
      return t('rail:Vip');
    case 'visa':
      return t('enum:visa');
    case 'additional':
      return t('main-menu:additionalCosts');
    case 'car':
      return t('main-menu:carRental');
    case 'insurance':
      return t('main-menu:insurance');
  }
};
