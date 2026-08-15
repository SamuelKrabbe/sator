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

// Localized holds one piece of staff-entered text in every locale the apps
// render, plus which one the staff member actually typed — the admin edit
// form reloads that one so editing round-trips through the original words
// rather than a translation of them.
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

// Localize fills every locale for one field. The first call doubles as
// language detection — DeepL reports the source language on the same
// response as the translation, so no separate detection request is needed.
// A source language this app has no column for is parked in PT by
// convention (the project's domain language); its EN/ES translations are
// still correct, since DeepL translates from any of its supported sources.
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
