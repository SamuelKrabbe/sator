package translation

import (
	"context"
	"fmt"
)

type Lang string

const (
	LangPT Lang = "pt"
	LangEN Lang = "en"
	LangES Lang = "es"
)

// Carries which locale the staff member typed, so the edit form reloads the
// original words rather than a translation of them.
type Localized struct {
	PT         string
	EN         string
	ES         string
	SourceLang Lang
}

type Translator interface {
	Translate(ctx context.Context, text string, target Lang) (string, Lang, error)
}

func (l *Localized) set(lang Lang, text string) {
	switch lang {
	case LangEN:
		l.EN = text
	case LangES:
		l.ES = text
	default:
		l.PT = text
	}
}

// The first call doubles as detection: DeepL reports the source language with the
// translation. Unsupported sources are parked under PT, translations still valid.
func Localize(ctx context.Context, t Translator, text string) (Localized, error) {
	if text == "" {
		return Localized{SourceLang: LangPT}, nil
	}

	first, detected, err := t.Translate(ctx, text, LangEN)
	if err != nil {
		return Localized{}, fmt.Errorf("translating to en: %w", err)
	}

	source := detected
	if source != LangPT && source != LangEN && source != LangES {
		source = LangPT
	}

	out := Localized{SourceLang: source}
	out.set(source, text)
	if source != LangEN {
		out.EN = first
	}

	for _, target := range []Lang{LangPT, LangES} {
		if target == source {
			continue
		}
		translated, _, err := t.Translate(ctx, text, target)
		if err != nil {
			return Localized{}, fmt.Errorf("translating to %s: %w", target, err)
		}
		out.set(target, translated)
	}

	return out, nil
}
