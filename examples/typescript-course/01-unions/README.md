# Unions: add up payments

Complete `totalReceived` in `payments.ts`. It must return the cents that the shop has really received.

```ts
totalReceived([
  { status: "paid", cents: 1000 },
  { status: "pending", cents: 500 },
  { status: "refunded", cents: 800, returnedCents: 300 },
]); // 1500
```

- A `paid` payment counts in full.
- A `pending` payment does not count.
- A `refunded` payment counts what was paid minus what was returned.
- An empty list gives `0`.
- Do not modify the list or the payments.
