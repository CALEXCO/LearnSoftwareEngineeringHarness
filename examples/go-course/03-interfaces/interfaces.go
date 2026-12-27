package interfaces

// Shape is anything that can calculate its own area.
type Shape interface {
	Area() float64
}

type Rectangle struct {
	Width, Height float64
}

type Circle struct {
	Radius float64
}

func (r Rectangle) Area() float64 {
	// TODO: write your solution
	return 0
}

func (c Circle) Area() float64 {
	// TODO: write your solution
	return 0
}

// TotalArea adds up the area of all the shapes.
func TotalArea(shapes []Shape) float64 {
	// TODO: write your solution
	return 0
}
