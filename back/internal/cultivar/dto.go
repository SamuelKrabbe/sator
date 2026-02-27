package cultivar

type CultivarRequest struct {
	Name      string `json:"name"`
	PmsGolden string `json:"pms_golden"`
	PmsPodium string `json:"pms_podium"`
}
