package main

import (
	"fmt"
	"slices"

	student "exercise"
)

func tests() {
	compare := func(input, want []int) func() string {
		return func() string {
			if got := student.RemoveDuplicates(slices.Clone(input)); !slices.Equal(got, want) {
				return fmt.Sprintf("RemoveDuplicates(%v): expected %v, got %v", input, want, got)
			}
			return ""
		}
	}
	check("removes duplicates and keeps the order", compare([]int{3, 1, 3, 2, 1}, []int{3, 1, 2}))
	check("leaves a slice without duplicates unchanged", compare([]int{5, 4, 9}, []int{5, 4, 9}))
	check("all numbers are the same", compare([]int{7, 7, 7}, []int{7}))
	check("treats zero and negatives like any other number", compare([]int{0, -1, 0, -1}, []int{0, -1}))
	check("empty slice", compare([]int{}, []int{}))
	check("nil slice", compare(nil, nil))
	check("does not modify the input slice", func() string {
		original := []int{3, 1, 3, 2, 1}
		input := slices.Clone(original)
		student.RemoveDuplicates(input)
		if !slices.Equal(input, original) {
			return fmt.Sprintf("the input slice was %v and after calling your function it is %v", original, input)
		}
		return ""
	})
}
