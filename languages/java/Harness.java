final class Harness {
    static final class Failure extends RuntimeException {
        Failure(String message) { super(message); }
    }

    interface Check { void run() throws Exception; }

    /** Runs one case. The case fails if verify throws anything. */
    static void check(String name, Check verify) {
        System.out.println("\n@@case " + name);
        try {
            verify.run();
            System.out.println("\n@@pass");
        } catch (Failure f) {
            System.out.println("\n@@fail " + f.getMessage());
        } catch (StackOverflowError e) {
            System.out.println("\n@@fail your code keeps calling itself. Is the base case of the recursion missing?");
        } catch (Throwable e) {
            System.out.println("\n@@fail your code threw " + e);
        }
    }

    static void expect(String what, Object expected, Object actual) {
        if (!java.util.Objects.equals(expected, actual)) {
            throw new Failure(what + ": expected " + expected + ", got " + actual);
        }
    }

    static void end() { System.out.println("\n@@end"); }
}
