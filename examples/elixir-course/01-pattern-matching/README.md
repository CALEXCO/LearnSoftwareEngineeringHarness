# Pattern matching: read commands

Complete `parse` in `commands.ex`. It turns what a user types in a to-do list into data.

| Text | Result |
|---|---|
| `"list"` | `:list` |
| `"add buy milk"` | `{:add, "buy milk"}` |
| `"done 3"` | `{:done, 3}` |

- The title of `add` is everything after `"add "`, without changes. If it is empty, return `{:error, :empty_title}`.
- The number of `done` must be a whole number and nothing else. If it is not, for example `"done 3x"`, return `{:error, :invalid_number}`.
- For any other text, return `{:error, :unknown_command}`.
