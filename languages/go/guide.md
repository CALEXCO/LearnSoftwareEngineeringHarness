- Student files are in the root folder, all in one package named after the topic, for example `package slices` in `slices.go`. Never `package main`.
- There is exactly one hidden test file: `hidden/hidden.go`. It is `package main`, imports the student's package with `import student "exercise"` and defines `func tests()`. `main` is already defined in the harness.
- Only exported names can be tested. Compare floats with a tolerance.
- The go.mod file already exists: do not create it. Go version 1.24.

```go
package main

import (
	"fmt"

	student "exercise"
)

func tests() {
	check("adds two positive numbers", func() string {
		if got := student.Add(2, 3); got != 5 {
			return fmt.Sprintf("Add(2, 3): expected 5, got %d", got)
		}
		return ""
	})
}
```

## Tests that the student writes (final project), or that come with a change to review

The file is `project_test.go`, in the same package as the student's code, and uses the standard `testing` package. It calls exported names only.

```go
package sums

import "testing"

func TestAddsTwoNumbers(t *testing.T) {
	if got := Add(2, 3); got != 5 {
		t.Errorf("Add(2, 3) = %d, want 5", got)
	}
}
```
