package main

import (
	"fmt"
	"maps"

	student "exercise"
)

func tests() {
	compare := func(text string, want map[string]int) func() string {
		return func() string {
			if got := student.CountWords(text); !maps.Equal(got, want) {
				return fmt.Sprintf("CountWords(%q): expected %v, got %v", text, want, got)
			}
			return ""
		}
	}
	check("counts repeated words", compare("one two one", map[string]int{"one": 2, "two": 1}))
	check("is case-insensitive", compare("Hello HELLO hello", map[string]int{"hello": 3}))
	check("ignores repeated spaces", compare("  hello   world ", map[string]int{"hello": 1, "world": 1}))
	check("a text with only spaces has no words", compare("   ", map[string]int{}))
	check("returns an empty map, not nil, for an empty text", func() string {
		got := student.CountWords("")
		if got == nil {
			return "got nil"
		}
		if len(got) != 0 {
			return fmt.Sprintf("expected an empty map, got %v", got)
		}
		return ""
	})
}
