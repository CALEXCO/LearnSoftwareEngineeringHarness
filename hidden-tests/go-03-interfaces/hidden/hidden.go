package main

import (
	"fmt"
	"math"

	student "exercise"
)

// triangle does not exist in the student code: it checks that TotalArea
// depends on the interface and not on the concrete types.
type triangle struct{ base, height float64 }

func (t triangle) Area() float64 { return t.base * t.height / 2 }

func tests() {
	compare := func(what string, calculate func() float64, want float64) func() string {
		return func() string {
			if got := calculate(); !(math.Abs(got-want) < 1e-6) {
				return fmt.Sprintf("%s: expected %.4f, got %.4f", what, want, got)
			}
			return ""
		}
	}
	total := func(shapes ...student.Shape) func() float64 {
		return func() float64 { return student.TotalArea(shapes) }
	}
	rectangle := student.Rectangle{Width: 3, Height: 4}
	circle := student.Circle{Radius: 2}

	check("area of a rectangle", compare("3 x 4 rectangle", rectangle.Area, 12))
	check("area of a circle", compare("circle of radius 2", circle.Area, 4*math.Pi))
	check("total area of several shapes", compare("3 x 4 rectangle and circle of radius 2", total(rectangle, circle), 12+4*math.Pi))
	check("with no shapes the total area is 0", compare("TotalArea with no shapes", total(), 0))
	check("TotalArea works with a new shape", compare("triangle with base 6 and height 5", total(triangle{6, 5}), 15))
}
