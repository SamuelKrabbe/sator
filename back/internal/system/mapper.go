package system

func ToTransferOwnershipResponse(msg string) TransferOwnershipResponse {
	return TransferOwnershipResponse{
		Message: msg,
	}
}
