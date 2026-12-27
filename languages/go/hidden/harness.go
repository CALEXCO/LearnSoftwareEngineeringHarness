package main

import "fmt"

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
	tests()
	fmt.Print("\n@@end\n")
}
