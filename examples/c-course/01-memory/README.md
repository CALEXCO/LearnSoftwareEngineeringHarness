# Memory: trim a text

Complete `trim` in `trim.c`. It must return a new string without the spaces at the start and at the end of the text.

Example: `trim("  hello world ")` → `"hello world"`

- Only the space character `' '` is removed. The spaces between words stay.
- The result is always a new string, reserved with `malloc`. The caller frees it.
- If the text is empty or has only spaces, return a new empty string.
- Do not modify the original text. It is never `NULL`.
