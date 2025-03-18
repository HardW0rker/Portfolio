import classNames from 'classnames';
import React, { ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getBusinessTripServiceIconByType } from '@utils';

import {
  ArrowDownSmall,
  ArrowRight,
  WarningTriangleIcon
} from '../../../../../legacy/components/ui/icons';
import { FileList } from '../../../../../shared/entities/file-list';
import { Button } from '../../../../../shared/ui/button';
import { DirectionBlock } from '../../../../../shared/ui/direction-block';
import { Tablet } from '../../../../../shared/ui/tablet';
import { ValueDescription } from '../../../../../shared/ui/value-description';
import { IServicesTickets } from '../lib/types/ticked-road.types';
import { getNameService } from '../model/getNameService';
import { getTimeService } from '../model/getTimeService';

import './ticked-road-service-card.scss';

export const TickedRoadServiceCard = ({
  servicesTicket,
  isLastItem
}: {
  servicesTicket: IServicesTickets;
  isLastItem?: boolean;
}) => {
  //#region HOOKS
  const { t } = useTranslation('business-trip');
  //#endregion

  //#region STATES
  const [isOpenFileList, setOpenFileList] = useState<boolean>(false);
  //#endregion

  //#region CONSTANTS
  const {
    type,
    dateDeparture,
    dateArrival,
    nameDeparture,
    nameArrival,
    number,
    fileList,
    numberPassengers,
    passenger,
    datesNotCorrespond,
    duration
  } = servicesTicket;

  const tabletText = (
    <div className="ticked-road-service-card__tablet">
      <WarningTriangleIcon className="icon-red ticked-road-service-card__tablet-icon" />
      {t('datesNotCorrespond')}
    </div>
  );

  const buttonIconStyle = classNames({
    'icon-grey': true,
    'rotate-180': isOpenFileList
  });
  //#endregion

  //#region UTILS
  const serviceIcon: ReactNode = getBusinessTripServiceIconByType({
    type,
    count: 0,
    counterColor: 'company',
    className: 'icon-darkGrey',
    maxHeightLimit: true,
    size: 'small'
  });
  const serviceName: string = getNameService(type);
  const serviceDate: string = getTimeService({
    dateDeparture,
    dateArrival,
    type
  });
  //#endregion

  return (
    <div className="ticked-road-service">
      <div className="ticked-road-service__line-top" />
      {!isLastItem && <div className="ticked-road-service__line-bottom" />}
      <div className="ticked-road-service-card">
        <div className="ticked-road-service-card__pointer" />
        <div className="ticked-road-service-card__container">
          <div className="ticked-road-service-card__container-col">
            <div className="ticked-road-service-card__container-conntent">
              <div className="ticked-road-service-card__header">
                {serviceIcon}
                <p className="ticked-road-service-card__header-title">
                  {serviceName} {serviceDate}
                </p>
                <p className="ticked-road-service-card__header-number">
                  №{number}
                </p>
              </div>
              <div className="ticked-road-service-card__row">
                <DirectionBlock
                  from={nameDeparture}
                  to={nameArrival}
                  icon={<ArrowRight className="icon-accent" />}
                  extraClasses="ticked-road-service-card__direction"
                />
                {duration && (
                  <>
                    <div className="ticked-road-service-card__point" />
                    <p className="ticked-road-service-card__text">
                      {duration} {t('services:OnTheWay')}
                    </p>
                  </>
                )}
              </div>
              {datesNotCorrespond && <Tablet color="red" text={tabletText} />}
              {numberPassengers && (
                <ValueDescription
                  description={t('numberPassengers')}
                  value={numberPassengers}
                  valueFont="SM-Semibold"
                />
              )}
              {passenger && (
                <ValueDescription
                  description={t('passenger')}
                  value={passenger}
                  valueFont="SM-Semibold"
                />
              )}
            </div>
            <Button
              border={false}
              extraClass="ticked-road-service-card__button"
              onClick={() => setOpenFileList(prev => !prev)}
            >
              {t('files')}
              <ArrowDownSmall className={buttonIconStyle} />
            </Button>
          </div>
          {isOpenFileList && fileList && fileList.length > 0 && (
            <FileList fileList={fileList} />
          )}
        </div>
      </div>
    </div>
  );
};
