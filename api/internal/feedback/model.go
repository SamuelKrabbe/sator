package feedback

type Category string

const (
	CategoryBug      Category = "bug"
	CategoryFeedback Category = "feedback"
	CategoryOther    Category = "other"
)

func (c Category) Valid() bool {
	switch c {
	case CategoryBug, CategoryFeedback, CategoryOther:
		return true
	default:
		return false
	}
}
