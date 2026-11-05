// Package emailtext guarda o texto por idioma dos emails de convite e redefinição de senha.
// Espelha a busca de admin/src/i18n: só códigos conhecidos, o resto cai em pt.
package emailtext

type InviteText struct {
	Subject     string // verbo fmt.Sprintf: %s nome do app
	Heading     string
	Body        string // verbo fmt.Sprintf: %d horas até expirar
	ButtonLabel string
	Footer      string
}

type PasswordResetText struct {
	Subject     string // verbo fmt.Sprintf: %s nome do app
	Heading     string
	Body        string // verbo fmt.Sprintf: %d horas até expirar
	ButtonLabel string
	Footer      string
}

func Invite(lang string) InviteText {
	switch lang {
	case "en":
		return InviteText{
			Subject:     "You've been invited to %s",
			Heading:     "You've been invited!",
			Body:        "Your account is ready. Click the button below to set your password and sign in. This link expires in %d hours.",
			ButtonLabel: "Accept invitation",
			Footer:      "If you weren't expecting this email, you can ignore it.",
		}
	case "es":
		return InviteText{
			Subject:     "Invitación para acceder a %s",
			Heading:     "¡Recibiste una invitación!",
			Body:        "Ya creamos tu cuenta. Haz clic en el botón de abajo para crear tu contraseña e ingresar. Este enlace vence en %d horas.",
			ButtonLabel: "Aceptar invitación",
			Footer:      "Si no esperabas este correo, puedes ignorarlo.",
		}
	default: // "pt" e qualquer código não reconhecido
		return InviteText{
			Subject:     "Convite para acessar o %s",
			Heading:     "Você foi convidado!",
			Body:        "Sua conta foi criada. Clique no botão abaixo para criar sua senha e entrar. Este link expira em %d horas.",
			ButtonLabel: "Aceitar convite",
			Footer:      "Se você não esperava este e-mail, pode ignorá-lo.",
		}
	}
}

func PasswordReset(lang string) PasswordResetText {
	switch lang {
	case "en":
		return PasswordResetText{
			Subject:     "Reset your %s password",
			Heading:     "Reset your password",
			Body:        "We received a request to reset your account password. Click the button below to choose a new one. This link expires in %d hour(s).",
			ButtonLabel: "Reset password",
			Footer:      "If you didn't ask for this, you can ignore this email. Your current password will keep working.",
		}
	case "es":
		return PasswordResetText{
			Subject:     "Restablece tu contraseña de %s",
			Heading:     "Restablece tu contraseña",
			Body:        "Recibimos una solicitud para restablecer la contraseña de tu cuenta. Haz clic en el botón de abajo para elegir una nueva. Este enlace vence en %d hora(s).",
			ButtonLabel: "Restablecer contraseña",
			Footer:      "Si no lo solicitaste, puedes ignorar este correo. Tu contraseña actual seguirá funcionando.",
		}
	default: // "pt" e qualquer código não reconhecido
		return PasswordResetText{
			Subject:     "Redefina sua senha do %s",
			Heading:     "Redefina sua senha",
			Body:        "Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão abaixo para escolher uma nova senha. Este link expira em %d hora(s).",
			ButtonLabel: "Redefinir senha",
			Footer:      "Se você não pediu a redefinição, ignore este e-mail. Sua senha atual continua valendo.",
		}
	}
}
