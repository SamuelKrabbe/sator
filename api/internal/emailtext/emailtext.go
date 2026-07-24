// Package emailtext holds per-language copy for the admin-triggered
// transactional emails (invite, password reset). Mirrors the shape of
// admin/src/i18n's dictionaries[language] lookup: a fixed set of known
// language codes, defaulting to Portuguese on anything else.
package emailtext

type InviteText struct {
	Subject     string // fmt.Sprintf verb: %s app name
	Heading     string
	Body        string // fmt.Sprintf verb: %d expiry hours
	ButtonLabel string
	Footer      string
}

type PasswordResetText struct {
	Subject     string // fmt.Sprintf verb: %s app name
	Heading     string
	Body        string // fmt.Sprintf verb: %d expiry hours
	ButtonLabel string
	Footer      string
}

func Invite(lang string) InviteText {
	switch lang {
	case "en":
		return InviteText{
			Subject:     "You've been invited to %s",
			Heading:     "You've been invited!",
			Body:        "Your account has been created. Click the button below to set your password and access the system. This link expires in %d hours.",
			ButtonLabel: "Accept invite",
			Footer:      "If you weren't expecting this email, you can safely ignore it.",
		}
	case "es":
		return InviteText{
			Subject:     "Has sido invitado a %s",
			Heading:     "¡Has sido invitado!",
			Body:        "Tu cuenta ha sido creada. Haz clic en el botón de abajo para definir tu contraseña y acceder al sistema. Este enlace expira en %d horas.",
			ButtonLabel: "Aceptar invitación",
			Footer:      "Si no esperabas este correo, puedes ignorarlo de forma segura.",
		}
	default: // "pt" and any unrecognized code
		return InviteText{
			Subject:     "Convite para acessar o %s",
			Heading:     "Você foi convidado!",
			Body:        "Sua conta foi criada. Clique no botão abaixo para definir sua senha e acessar o sistema. Este link expira em %d horas.",
			ButtonLabel: "Aceitar convite",
			Footer:      "Se você não esperava este e-mail, pode ignorá-lo com segurança.",
		}
	}
}

func PasswordReset(lang string) PasswordResetText {
	switch lang {
	case "en":
		return PasswordResetText{
			Subject:     "Password reset - %s",
			Heading:     "Reset your password",
			Body:        "We received a request to reset your account password. Click the button below to choose a new one. This link expires in %d hour(s).",
			ButtonLabel: "Reset password",
			Footer:      "If you didn't request this, you can safely ignore this email — your current password will keep working.",
		}
	case "es":
		return PasswordResetText{
			Subject:     "Restablecimiento de contraseña - %s",
			Heading:     "Restablece tu contraseña",
			Body:        "Recibimos una solicitud para restablecer la contraseña de tu cuenta. Haz clic en el botón de abajo para elegir una nueva. Este enlace expira en %d hora(s).",
			ButtonLabel: "Restablecer contraseña",
			Footer:      "Si no solicitaste esto, puedes ignorar este correo de forma segura — tu contraseña actual seguirá funcionando.",
		}
	default: // "pt" and any unrecognized code
		return PasswordResetText{
			Subject:     "Redefinição de senha - %s",
			Heading:     "Redefinir sua senha",
			Body:        "Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão abaixo para escolher uma nova senha. Este link expira em %d hora(s).",
			ButtonLabel: "Redefinir senha",
			Footer:      "Se você não solicitou isso, pode ignorar este e-mail com segurança — sua senha atual continuará funcionando.",
		}
	}
}
