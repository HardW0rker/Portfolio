import { IImageWithUri, ITravelPolicyCompliant } from '../../../../../../shared/lib/types';

export interface ImapHotelInfo {
  stars?: number;
  name: string;
  rating?: number;
  tariffs: ITariffsHotelPopup;
  image?: IImageWithUri;
  imageLoading?: boolean;
}
export interface ITariffsHotelPopup {
  travelPolicyCompliant?: ITravelPolicyCompliant;
  isCorporateTariff?: boolean;
}
