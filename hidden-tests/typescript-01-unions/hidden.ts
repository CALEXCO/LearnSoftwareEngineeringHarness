import { check, end, expect } from "./harness.ts";
import { totalReceived, type Payment } from "./payments.ts";

function compare(payments: Payment[], want: number) {
  return () => {
    const got: number = totalReceived(structuredClone(payments));
    expect(`totalReceived(${JSON.stringify(payments)})`, want, got);
  };
}

check("adds up the paid payments", compare([{ status: "paid", cents: 1000 }, { status: "paid", cents: 250 }], 1250));
check("ignores the pending payments", compare([{ status: "pending", cents: 500 }, { status: "paid", cents: 100 }], 100));
check("subtracts what was returned", compare([{ status: "refunded", cents: 800, returnedCents: 300 }], 500));
check("a full refund adds nothing", compare([{ status: "refunded", cents: 800, returnedCents: 800 }], 0));
check("empty list", compare([], 0));
check("does not modify the payments", () => {
  const given: Payment[] = [{ status: "refunded", cents: 800, returnedCents: 300 }, { status: "pending", cents: 5 }];
  const before = structuredClone(given);
  totalReceived(given);
  expect("the payments after calling your function", before, given);
});
end();
