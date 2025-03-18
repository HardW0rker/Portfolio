import { IMoney } from '../../../../../../../shared/lib/types';
import { IClasterPoint } from '../../../../../ui/maps/yandex/сluster/claster.types';
import useGetCurrencyAmount from '../../../../../../../shared/lib/hooks/useGetCurrencyAmount.hook';

export function sortMinPrice(points: IClasterPoint[]): {
  minPrice: IMoney | undefined;
  isPriceOnRequest: boolean;
} {
  const pricingPoints: IClasterPoint[] = points.filter(
    (point: IClasterPoint) => point.hotel?.minPrice
  );
  const minPoint: IClasterPoint = pricingPoints.sort(
    (a: IClasterPoint, b: IClasterPoint) =>
      a.hotel.minPrice && b.hotel.minPrice
        ? a.hotel.minPrice.amount - b.hotel.minPrice.amount
        : -1
  )[0];
  const isPriceOnRequest: boolean =
    points.filter((point: IClasterPoint) => point.hotel.isPriceOnRequest)
      .length > 0;
  if (minPoint) {
    return {
      minPrice: minPoint.hotel.minPrice,
      isPriceOnRequest
    };
  }
  return {
    minPrice: undefined,
    isPriceOnRequest
  };
}
export function getSingleBagePrice({
  count,
  minPrice,
  isPriceOnRequest,
  getAmount,
  t
}: {
  count: number;
  minPrice?: IMoney;
  isPriceOnRequest?: boolean;
  getAmount: (currencyCode: string, amount: number) => string;
  // @ts-ignore
  t: (args: string) => string;
}): string {
  return minPrice?.amount
    ? `${count} ${t('From')} ${getAmount(minPrice.currencyCode, minPrice.amount)}`
    : `${count} ${isPriceOnRequest ? t('OnRequest') : '0'}`;
}

export function getIsSingleClaster(clasterPoints: IClasterPoint[]) {
  return (
    clasterPoints.length &&
    clasterPoints.filter(
      (clasterPoint: IClasterPoint) =>
        Math.abs(
          clasterPoint.geometry.coordinates[0] -
            clasterPoints[0]?.geometry.coordinates[0]
        ) < 0.00003 &&
        Math.abs(
          clasterPoint.geometry.coordinates[1] -
            clasterPoints[0]?.geometry.coordinates[1]
        ) < 0.00003
    ).length === clasterPoints.length
  );
}
