import React from 'react';

import {
  IServicesTickets,
  ITickedRoad,
  ITicketList
} from '../lib/types/ticked-road.types';

import { TickedRoadHeader } from './ticked-road-header';
import { TickedRoadServiceCard } from './ticked-road-service-card';

import './ticked-road.scss';

export const TickedRoad = ({ ticketList }: ITickedRoad) => {
  return (
    <div className="ticked-road__container">
      {ticketList.map((ticket: ITicketList, ticketIndex: number) => {
        const { city, date, servicesTickets } = ticket;
        return (
          <div className="ticked-road__ticked">
            <TickedRoadHeader
              city={city}
              date={date}
              isFirstItem={ticketIndex === 0}
            />
            {servicesTickets.map(
              (servicesTicket: IServicesTickets, servicesIndex: number) => (
                <TickedRoadServiceCard
                  servicesTicket={servicesTicket}
                  key={servicesTicket.number}
                  isLastItem={
                    ticketList.length - 1 === ticketIndex &&
                    servicesTickets.length - 1 === servicesIndex
                  }
                />
              )
            )}
          </div>
        );
      })}
    </div>
  );
};
