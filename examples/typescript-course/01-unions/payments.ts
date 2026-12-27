/** A payment is always in one of these three states. */
export type Payment =
  | { status: "pending"; cents: number }
  | { status: "paid"; cents: number }
  | { status: "refunded"; cents: number; returnedCents: number };

/** Returns the cents that the shop has really received. */
export function totalReceived(payments: Payment[]): number {
  // TODO: write your solution
  return -1;
}
