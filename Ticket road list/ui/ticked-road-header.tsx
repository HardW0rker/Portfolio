import React from 'react';

import './ticked-road-header.scss';
import useGetAccountSettings from '../../../../../shared/lib/hooks/useGetAccountSettings.hook';
import { getDateMonthWithWeekday } from '../../../../../shared/lib/services/dates-formates.service';

export const TickedRoadHeader = ({
  city,
  date,
  isFirstItem
}: {
  city: string;
  date: string;
  isFirstItem?: boolean;
}) => {
  const { accountLanguage } = useGetAccountSettings();
  return (
    <div className="ticked-road-header">
      {!isFirstItem && <div className="ticked-road-header__line-top" />}
      <div className="ticked-road-header__line-bottom" />
      <div className="ticked-road-header__container">
        <div className="ticked-road-header__pointer" />
        <p className="ticked-road-header__text">
          {city},{' '}
          {getDateMonthWithWeekday({
            date,
            language: accountLanguage,
            withDayOfWeek: false
          })}
        </p>
      </div>
    </div>
  );
};
