- The student writes a module in the root folder, named after the topic: a header with the types and signatures, and a source file, for example `sums.h` and `sums.c`. No subfolders. Do not use the name of a standard header.
- Never define `main` in the student's files. Never create `main.c`, `tests.c` or a `Makefile`: the `Makefile` already exists.
- There is exactly one hidden test file: `hidden.c`. It includes `harness.h` and the student's header, and its `main` ends with `end();`.
- `check(name, function)` takes a `void function(void)`. The case passes if the function returns, and fails if it calls `fail(format, ...)`, which works like `printf` and stops the case. Print a possible `NULL` string as `"NULL"`.
- Never name a student function or type `check`, `fail`, `end` or `harness_...`.
- The code is C17, compiled with AddressSanitizer and UndefinedBehaviorSanitizer: an invalid access, a double free or a signed overflow makes the case fail. Each case runs in its own process, so global variables start again in each one.
- Memory leaks are not detected. If a goal is to free memory, test something that can be seen, for example that a destroy function sets the caller's pointer to `NULL`.
- The statement and the header say who owns each pointer, who frees it, and whether it can be `NULL`.
- The starter functions return a dummy value, such as `0` or `NULL`, so that they compile. The tests check a pointer for `NULL` before they use it.

```c
#include "harness.h"
#include "sums.h"

static void adds_two_positive_numbers(void) {
    int got = add(2, 3);
    if (got != 5) fail("add(2, 3): expected 5, got %d", got);
}

int main(void) {
    check("adds two positive numbers", adds_two_positive_numbers);
    end();
}
```

## Tests that the student writes (final project), or that come with a change to review

The file is `tests.c`. It uses the standard `assert.h` and the student's header only, not `harness.h`. `make test` compiles it and runs it.

```c
#include <assert.h>
#include <stdio.h>

#include "sums.h"

static void test_adds_two_numbers(void) {
    assert(add(2, 3) == 5);
}

int main(void) {
    test_adds_two_numbers();
    puts("All the tests pass");
}
```
