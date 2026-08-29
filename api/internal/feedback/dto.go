package feedback

type FeedbackRequest struct {
	Category string `json:"category" validate:"required,oneof=bug feedback other"`
	Message  string `json:"message" validate:"required"`
}
