# OOP: a bank account

Complete the class in `BankAccount.java`. An account starts with a balance of 0 cents.

- `deposit(cents)` adds money to the account.
- `withdraw(cents)` takes money out of the account.
- `getBalance()` returns the current balance.

Rules:

- If an amount is zero or negative, throw `IllegalArgumentException`.
- If there is not enough money to withdraw, throw `IllegalStateException`.
- A rejected operation must not change the balance.

Think about which parts of the object should be private.
