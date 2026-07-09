package system

func ToResponse(msg string) TransferOwnershipResponse {
	return TransferOwnershipResponse{
		Message: msg,
	}
}
