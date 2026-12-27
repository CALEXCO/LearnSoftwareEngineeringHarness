import java.lang.reflect.Modifier;

public class Hidden {
    static BankAccount accountWith(long cents) {
        BankAccount c = new BankAccount();
        c.deposit(cents);
        return c;
    }

    static void rejects(String what, Class<? extends Exception> expected, BankAccount account, Runnable operation) {
        long before = account.getBalance();
        try {
            operation.run();
        } catch (RuntimeException e) {
            if (!expected.isInstance(e)) {
                throw new Harness.Failure(what + ": expected " + expected.getSimpleName() + ", got " + e);
            }
            Harness.expect("balance after the rejected " + what, before, account.getBalance());
            return;
        }
        throw new Harness.Failure(what + ": expected " + expected.getSimpleName() + ", but nothing was thrown");
    }

    public static void main(String[] args) {
        Harness.check("a new account is empty", () -> Harness.expect("balance", 0L, new BankAccount().getBalance()));
        Harness.check("deposits add up", () -> {
            BankAccount c = accountWith(100);
            c.deposit(50);
            Harness.expect("balance after depositing 100 and 50", 150L, c.getBalance());
        });
        Harness.check("a withdrawal reduces the balance", () -> {
            BankAccount c = accountWith(100);
            c.withdraw(30);
            Harness.expect("balance after depositing 100 and withdrawing 30", 70L, c.getBalance());
        });
        Harness.check("the whole balance can be withdrawn", () -> {
            BankAccount c = accountWith(100);
            c.withdraw(100);
            Harness.expect("balance after withdrawing everything", 0L, c.getBalance());
        });
        Harness.check("rejects withdrawing more than the balance", () -> {
            BankAccount c = accountWith(100);
            rejects("withdraw(101) with a balance of 100", IllegalStateException.class, c, () -> c.withdraw(101));
        });
        Harness.check("rejects amounts that are zero or negative", () -> {
            BankAccount c = accountWith(100);
            for (long n : new long[] {0, -5}) {
                rejects("deposit(" + n + ")", IllegalArgumentException.class, c, () -> c.deposit(n));
                rejects("withdraw(" + n + ")", IllegalArgumentException.class, c, () -> c.withdraw(n));
            }
        });
        Harness.check("two accounts do not share their balance", () -> {
            BankAccount first = accountWith(100);
            BankAccount second = new BankAccount();
            Harness.expect("balance of the untouched account", 0L, second.getBalance());
            Harness.expect("balance of the account with money", 100L, first.getBalance());
        });
        Harness.check("the state is private", () -> {
            for (var field : BankAccount.class.getDeclaredFields()) {
                if (!field.isSynthetic() && !Modifier.isPrivate(field.getModifiers()) && !Modifier.isFinal(field.getModifiers())) {
                    throw new Harness.Failure("the field \"" + field.getName() + "\" can be changed from outside the class");
                }
            }
        });
        Harness.end();
    }
}
