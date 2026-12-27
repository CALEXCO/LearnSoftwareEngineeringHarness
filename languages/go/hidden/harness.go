package main

import (
	"fmt"
	"runtime/debug"
)

// check runs one case. verify returns why it fails, or "" if it passes.
func check(name string, verify func() string) {
	fmt.Printf("\n@@case %s\n", name)
	failure := func() (failure string) {
		defer func() {
			if r := recover(); r != nil {
				failure = fmt.Sprintf("your code panicked: %v", r)
			}
		}()
		return verify()
	}()
	if failure == "" {
		fmt.Print("\n@@pass\n")
	} else {
		fmt.Printf("\n@@fail %s\n", failure)
	}
}

func main() {
	// Endless recursion is reported when the stack is full. Filling the default, 1 GB, takes too long on a slow computer
	debug.SetMaxStack(64 << 20)
	tests()
	fmt.Print("\n@@end\n")
}
