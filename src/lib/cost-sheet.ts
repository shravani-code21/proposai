export const MAX_DISCOUNT_SHARE = 0.2;

export function costSheetTotal(input: {
  basePrice: number;
  floorRise: number;
  parking: number;
  club: number;
  other: number;
  discount: number;
  gstRate: number;
}) {
  const subtotal =
    input.basePrice + input.floorRise + input.parking + input.club + input.other - input.discount;
  return { subtotal, total: Math.round(subtotal * (1 + input.gstRate)) };
}
