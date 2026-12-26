interface Place {
  number: number;
  price?: number;
  priceNonRefundable?: number;
}

interface Compartment {
  /** Only the free seats: a shorter list means the compartment is partly taken. */
  places: number[];
}

type SeatSelection =
  | {
      /** The click changed the selection. */
      kind: 'changed';
      /** Seat numbers selected after the click, ascending. */
      numbers: number[];
    }
  | {
      /** The click would go over the seat limit, so the selection stays as it was. */
      kind: 'limitReached';
      /** Most seats one selection may hold. */
      limit: number;
    };

interface NextSeatSelectionArgs {
  /** Seats selected before the click. */
  selected: readonly number[];
  /** The free seat the user clicked. */
  clicked: number;
  /** The tariff sells the whole compartment. */
  isWholeCompartmentTariff: boolean;
  /** More than one seat may be selected. */
  isMultipleSelectable: boolean;
  /** Most seats one selection may hold; no limit when absent. */
  maxCount?: number;
  compartments: readonly Compartment[];
}

interface SelectionPriceArgs {
  /** Selected seat numbers, ascending. */
  numbers: readonly number[];
  places: readonly Place[];
  /** Prices come from the non-refundable tariff. */
  isNonRefundable: boolean;
  /** The tariff sells the whole compartment, each seat priced as the compartment. */
  isWholeCompartmentTariff: boolean;
  compartments: readonly Compartment[];
  /** Fee added per seat, or once per compartment under a whole-compartment tariff. */
  fee: number;
}

const sortAscending = (numbers: readonly number[]): number[] =>
  [...numbers].sort((a, b) => a - b);

const findCompartmentPlaces = (
  seatNumber: number,
  compartments: readonly Compartment[]
): number[] | null =>
  compartments.find(({ places }) => places.includes(seatNumber))?.places ??
  null;

/**
 * The selection after a click on a free seat: under a whole-compartment tariff the click takes the
 * compartment, and a second click drops it; otherwise it toggles the seat, replaces it when only
 * one seat is allowed, and stops at the limit.
 *
 * @example
 * const compartments = [{ places: [5, 6, 7, 8] }];
 * getNextSeatSelection({ selected: [3], clicked: 6, isWholeCompartmentTariff: true, isMultipleSelectable: false, compartments });
 * // → { kind: 'changed', numbers: [5, 6, 7, 8] }
 * getNextSeatSelection({ selected: [3], clicked: 5, isWholeCompartmentTariff: false, isMultipleSelectable: true, maxCount: 1, compartments });
 * // → { kind: 'limitReached', limit: 1 }
 */
const getNextSeatSelection = ({
  selected,
  clicked,
  isWholeCompartmentTariff,
  isMultipleSelectable,
  maxCount,
  compartments
}: NextSeatSelectionArgs): SeatSelection => {
  if (isWholeCompartmentTariff) {
    const compartment = findCompartmentPlaces(clicked, compartments) ?? [
      clicked
    ];
    const isCompartmentSelected = selected.some(seatNumber =>
      compartment.includes(seatNumber)
    );
    return {
      kind: 'changed',
      numbers: isCompartmentSelected ? [] : sortAscending(compartment)
    };
  }
  if (selected.includes(clicked)) {
    return {
      kind: 'changed',
      numbers: selected.filter(seatNumber => seatNumber !== clicked)
    };
  }
  if (!isMultipleSelectable) return { kind: 'changed', numbers: [clicked] };
  if (maxCount !== undefined && selected.length >= maxCount) {
    return { kind: 'limitReached', limit: maxCount };
  }
  return { kind: 'changed', numbers: sortAscending([...selected, clicked]) };
};

/**
 * Total of the selection: a compartment under a whole-compartment tariff costs one seat's price
 * and one fee, any other selection the sum of its seats, each with its fee.
 *
 * @example
 * const places = [{ number: 1, price: 100 }, { number: 2, price: 100 }];
 * const rest = { places, isNonRefundable: false, compartments: [{ places: [1, 2] }], fee: 10 };
 * getSelectionPrice({ numbers: [1, 2], isWholeCompartmentTariff: false, ...rest }); // → 220
 * getSelectionPrice({ numbers: [1, 2], isWholeCompartmentTariff: true, ...rest }); // → 110
 */
const getSelectionPrice = ({
  numbers,
  places,
  isNonRefundable,
  isWholeCompartmentTariff,
  compartments,
  fee
}: SelectionPriceArgs): number => {
  if (!numbers.length) return 0;
  const prices = numbers.map(seatNumber => {
    const place = places.find(({ number }) => number === seatNumber);
    return (isNonRefundable ? place?.priceNonRefundable : place?.price) ?? 0;
  });
  const isWholeCompartment =
    isWholeCompartmentTariff &&
    findCompartmentPlaces(numbers[0], compartments) !== null;
  return isWholeCompartment
    ? prices[0] + fee
    : prices.reduce((sum, price) => sum + price, 0) + fee * prices.length;
};

/**
 * Compartments one traveller may buy out: every seat of them free and open to this traveller.
 * A compartment is listed as soon as it has one free seat, so it counts only when its free seats
 * are as many as the carriage puts in one.
 *
 * @example
 * getBuyoutCompartments([{ places: [1, 2, 3, 4] }, { places: [5, 6, 7] }], 4, [1, 2, 3, 4, 5, 6, 7]);
 * // → [{ places: [1, 2, 3, 4] }]
 */
const getBuyoutCompartments = (
  compartments: readonly Compartment[],
  capacity: number,
  freeNumbers: readonly number[]
): Compartment[] =>
  compartments.filter(
    ({ places }) =>
      capacity > 0 &&
      places.length === capacity &&
      places.every(seatNumber => freeNumbers.includes(seatNumber))
  );

export { getBuyoutCompartments, getNextSeatSelection, getSelectionPrice };
export type { Compartment, Place, SeatSelection };
