package cultivar

type CultivarResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	PmsGolden string `json:"pms_golden"`
	PmsPodium string `json:"pms_podium"`
	CreatedBy string `json:"created_by"`
	UpdatedBy string `json:"updated_by"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

type CultivarCreateRequest struct {
	Name      string `json:"name"`
	PmsGolden string `json:"pms_golden"`
	PmsPodium string `json:"pms_podium"`
}

type CultivarUpdateRequest struct {
	Name      *string `json:"name"`
	PmsGolden *string `json:"pms_golden"`
	PmsPodium *string `json:"pms_podium"`
}
