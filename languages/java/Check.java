/** A small helper to write tests without extra libraries. You do not need to change it. */
public class Check {
    public interface Code {
        void run() throws Exception;
    }

    private static boolean failed = false;

    /** Runs one test. It fails if the code throws anything. */
    public static void test(String name, Code code) {
        try {
            code.run();
            System.out.println("ok      " + name);
        } catch (Throwable e) {
            System.out.println("FAILED  " + name + ": " + (e instanceof AssertionError ? e.getMessage() : e));
            if (!failed) {
                failed = true;
                // The program ends with an error code when any test fails
                Runtime.getRuntime().addShutdownHook(new Thread(() -> Runtime.getRuntime().halt(1)));
            }
        }
    }

    public static void equal(Object expected, Object actual) {
        if (!java.util.Objects.equals(expected, actual)) {
            throw new AssertionError("expected " + expected + ", got " + actual);
        }
    }

    public static void isTrue(String what, boolean condition) {
        if (!condition) {
            throw new AssertionError("expected to be true: " + what);
        }
    }

    /** Passes only if the code throws an exception of this type. */
    public static void fails(Class<? extends Throwable> type, Code code) {
        try {
            code.run();
        } catch (Throwable e) {
            if (type.isInstance(e)) {
                return;
            }
            throw new AssertionError("expected " + type.getSimpleName() + ", got " + e);
        }
        throw new AssertionError("expected " + type.getSimpleName() + ", but nothing was thrown");
    }
}
