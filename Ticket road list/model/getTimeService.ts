import { TServiceType } from '@types';

import useGetAccountSettings from '../../../../../shared/lib/hooks/useGetAccountSettings.hook';
import {
  getDatesIntervalStringLocalisation,
  getDateWithTimeString
} from '../../../../../shared/lib/services/dates-formates.service';

export const getTimeService = ({
  dateDeparture,
  dateArrival,
  type
}: {
  dateDeparture: string;
  dateArrival?: string;
  type: TServiceType;
}): string => {
  const { accountLanguage } = useGetAccountSettings();
  if (type === 'hotel') {
    return getDatesIntervalStringLocalisation(
      dateDeparture,
      dateArrival,
      accountLanguage,
      false,
      false
    );
  }
  const { dateTimeStringWithYears } = getDateWithTimeString(
    dateDeparture,
    accountLanguage
  );
  return dateTimeStringWithYears || '';
};
