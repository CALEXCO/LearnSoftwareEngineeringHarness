- Student files are in the root folder, one module per file, named after the topic, for example `sums.ex` with `defmodule Sums`. There is no Mix project and there are no dependencies. Do not use the name of a standard module, such as `Enum` or `List`.
- There is exactly one hidden test file: `hidden.exs`. It is a script that calls the student's module, and its last line is `Harness.finish()`.
- `Harness.expect(what, expected, actual)` compares with `===`. Fail in any other way with `Harness.fail("message")`. Compare other floats with a tolerance.
- To test that an exception is raised, rescue that exact exception inside the check, and call `Harness.fail` outside the `try` if it did not happen.
- Each check runs in its own process. If the exercise uses processes, start them inside the check, and give every `receive` in the tests an `after`.
- Never name a student module `Harness`, or a student file `harness.ex`, `build.exs` or `hidden.exs`.
- The starter functions have `@doc` and `@spec`, and return `nil`. Start the names of unused parameters with `_` only if the student does not need them.

```elixir
Harness.check("adds two positive numbers", fn ->
  Harness.expect("Sums.add(2, 3)", 5, Sums.add(2, 3))
end)

Harness.finish()
```

## Tests that the student writes (final project), or that come with a change to review

The file is `project_test.exs` and uses ExUnit. It uses public functions only.

```elixir
ExUnit.start()

defmodule ProjectTest do
  use ExUnit.Case

  test "adds two numbers" do
    assert Sums.add(2, 3) == 5
  end
end
```
