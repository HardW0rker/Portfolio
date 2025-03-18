import { TServiceType } from '@types';

import { IFile } from '../../../../../../shared/entities/file-list';

export interface ITickedRoad {
  ticketList: ITicketList[];
}

export interface ITicketList {
  city: string;
  date: string;
  servicesTickets: IServicesTickets[];
}

export interface IServicesTickets {
  type: TServiceType;
  dateDeparture: string;
  dateArrival?: string;
  number: string;
  nameDeparture: string;
  nameArrival: string;
  fileList?: IFile[];
  numberPassengers?: number;
  passenger?: string;
  datesNotCorrespond?: boolean;
  duration?: string;
}
