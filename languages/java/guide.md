- Student classes are in the root folder and in the default package, one public class per file, for example `BankAccount.java`.
- There is exactly one hidden test file: `Hidden.java`, with `public class Hidden` and a `main` that ends with `Harness.end();`.
- `Harness.expect(what, expected, actual)` compares with `equals`: use `5L` for a `long` and `5` for an `int`. Fail in any other way with `throw new Harness.Failure("message")`.
- Code inside `Harness.check` can throw checked exceptions.
- Never name a student class `Harness` or `Hidden`.

```java
public class Hidden {
    public static void main(String[] args) {
        Harness.check("adds two positive numbers", () -> Harness.expect("Sums.add(2, 3)", 5, Sums.add(2, 3)));
        Harness.end();
    }
}
```

## Tests that the student writes (final project), or that come with a change to review

The file is `Tests.java`. JUnit is not available. The student receives a helper, `Check.java`, that already exists: do not create it and never name a student class `Check` or `Tests`. It has `Check.test(name, code)`, `Check.equal(expected, actual)`, `Check.isTrue(what, condition)` and `Check.fails(ExceptionType.class, code)`.

```java
public class Tests {
    public static void main(String[] args) {
        Check.test("adds two numbers", () -> Check.equal(5, Sums.add(2, 3)));
    }
}
```
