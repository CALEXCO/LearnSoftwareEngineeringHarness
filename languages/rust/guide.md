- The student writes one module in the root folder, named after the topic, for example `borrowing.rs`. Everything tested must be `pub`.
- There is exactly one hidden test file: `hidden.rs`. It is the crate root: it declares `mod harness;` and the student's module, and its `main` ends with `harness::end();`.
- It is compiled with `rustc --edition 2021`, without Cargo: no external crates.
- Types that the tests print or compare need `#[derive(Debug, PartialEq)]` in the starter code, already written.

```rust
mod harness;
mod sums;

use harness::check;

fn main() {
    check("adds two positive numbers", || {
        let got = sums::add(2, 3);
        if got == 5 {
            Ok(())
        } else {
            Err(format!("add(2, 3): expected 5, got {got}"))
        }
    });
    harness::end();
}
```

## Tests that the student writes (final project), or that come with a change to review

The file is `tests.rs`. It is a crate root compiled with `rustc --test`: it declares the student's module and uses its `pub` items only.

```rust
mod sums;

#[test]
fn adds_two_numbers() {
    assert_eq!(sums::add(2, 3), 5);
}
```
