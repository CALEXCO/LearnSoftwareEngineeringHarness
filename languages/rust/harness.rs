use std::panic::{catch_unwind, set_hook, AssertUnwindSafe};

/// Runs one case. `verify` returns `Err` with the explanation if it fails.
pub fn check(name: &str, verify: impl FnOnce() -> Result<(), String>) {
    set_hook(Box::new(|_| {}));
    println!("\n@@case {name}");
    let result = catch_unwind(AssertUnwindSafe(verify)).unwrap_or_else(|p| {
        let cause = p
            .downcast_ref::<String>()
            .map(String::as_str)
            .or_else(|| p.downcast_ref::<&str>().copied())
            .unwrap_or("unknown reason");
        Err(format!("your code panicked: {cause}"))
    });
    match result {
        Ok(()) => println!("\n@@pass"),
        Err(failure) => println!("\n@@fail {}", failure.replace('\n', " ")),
    }
}

pub fn end() {
    println!("\n@@end");
}
