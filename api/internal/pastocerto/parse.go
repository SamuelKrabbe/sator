package pastocerto

import (
	"regexp"
	"strconv"
	"strings"
)

// Pasto Certo publishes its values as free text, spelled differently from one
// cultivar to the next ("Média / Alta", "Médio/alto", "Médio a Alta").

var foldAccents = strings.NewReplacer(
	"á", "a", "à", "a", "â", "a", "ã", "a",
	"é", "e", "ê", "e", "í", "i",
	"ó", "o", "ô", "o", "õ", "o", "ú", "u", "ç", "c",
)

func normalize(s string) string {
	return strings.Join(strings.Fields(foldAccents.Replace(strings.ToLower(s))), " ")
}

// Pasto Certo's five steps are Baixa, Média/baixa, Média, Média/alta and Alta. Its
// "Muito" ends sit past them and clamp to the nearest step; "Favorável" is how it
// words intercropping ease, where other cultivars of the same field say "Alta".
var scaleWords = map[string]int16{
	"baixa": 1, "baixo": 1, "muito baixa": 1, "muito baixo": 1, "desfavoravel": 1,
	"media": 3, "medio": 3, "intermediaria": 3, "intermediario": 3,
	"alta": 5, "alto": 5, "muito alta": 5, "muito alto": 5, "favoravel": 5,
}

var scaleSeparator = regexp.MustCompile(`\s*/\s*|\s+a\s+|\s*-\s*`)

// parseScale reads one of Pasto Certo's levels, or a pair of neighbours, as 1–5.
func parseScale(raw string) (int16, bool) {
	parts := scaleSeparator.Split(normalize(raw), -1)
	switch len(parts) {
	case 1:
		v, ok := scaleWords[parts[0]]
		return v, ok
	case 2:
		a, okA := scaleWords[parts[0]]
		b, okB := scaleWords[parts[1]]
		if !okA || !okB {
			return 0, false
		}
		if a == b {
			return a, true
		}
		// Only neighbouring steps make an in-between one; "Baixa/Alta" says nothing.
		if lo, hi := min(a, b), max(a, b); hi-lo == 2 {
			return lo + 1, true
		}
	}
	return 0, false
}

// Range is one numeric span; a nil end is open.
type Range struct {
	Lower *float64
	Upper *float64
}

var (
	numberToken   = regexp.MustCompile(`[-−]?(?:\d[\d.,]*\d|\d)`)
	thousandsForm = regexp.MustCompile(`^\d{1,3}(\.\d{3})+(,\d+)?$`)
)

// parseNumber reads Brazilian notation: dots group thousands, the comma is decimal.
func parseNumber(token string) (float64, bool) {
	if strings.Contains(token, ".") {
		if !thousandsForm.MatchString(token) {
			return 0, false
		}
		token = strings.ReplaceAll(token, ".", "")
	}
	f, err := strconv.ParseFloat(strings.Replace(token, ",", ".", 1), 64)
	return f, err == nil
}

var (
	upperOnlyPrefixes = []string{"menor que", "ate ", "abaixo de", "<"}
	lowerOnlyPrefixes = []string{"maior que", "acima de", "mais de", ">"}
	rangeJoiners      = map[string]bool{"a": true, "-": true, "–": true, "ate": true}
)

// signedNumbers reads every number in text, a leading "-" or "−" making it
// negative. A sign straight after a digit is the dash of "40-60", so it joins.
func signedNumbers(text string) ([]float64, [][]int, bool) {
	locs := numberToken.FindAllStringIndex(text, -1)
	nums := make([]float64, 0, len(locs))
	for _, loc := range locs {
		token, negative := text[loc[0]:loc[1]], false
		if rest, found := cutSign(token); found {
			if loc[0] > 0 && text[loc[0]-1] >= '0' && text[loc[0]-1] <= '9' {
				loc[0] = loc[1] - len(rest)
			} else {
				negative = true
			}
			token = rest
		}
		n, ok := parseNumber(token)
		if !ok {
			return nil, nil, false
		}
		if negative {
			n = -n
		}
		nums = append(nums, n)
	}
	return nums, locs, true
}

func cutSign(token string) (string, bool) {
	if rest, ok := strings.CutPrefix(token, "-"); ok {
		return rest, true
	}
	return strings.CutPrefix(token, "−")
}

// parseRange reads "4,0 a 6,0", "40-60", "20", "-50 a 100", "Até 2 cm" or "> 800".
// Anything with a third number, or two numbers not joined as a span, is not a range.
func parseRange(raw string) (Range, bool) {
	text := normalize(raw)
	nums, locs, ok := signedNumbers(text)
	if !ok {
		return Range{}, false
	}

	switch len(nums) {
	case 1:
		n := nums[0]
		for _, p := range upperOnlyPrefixes {
			if strings.HasPrefix(text, p) {
				return Range{Upper: &n}, true
			}
		}
		for _, p := range lowerOnlyPrefixes {
			if strings.HasPrefix(text, p) {
				return Range{Lower: &n}, true
			}
		}
		return Range{Lower: &n, Upper: &n}, true
	case 2:
		if !rangeJoiners[strings.TrimSpace(text[locs[0][1]:locs[1][0]])] || nums[0] > nums[1] {
			return Range{}, false
		}
		return Range{Lower: &nums[0], Upper: &nums[1]}, true
	}
	return Range{}, false
}

// span joins two seasons into one dry-to-wet range: the lowest end to the highest.
// An end open in either season is open in the join.
func span(a, b Range) Range {
	pick := func(x, y *float64, keep func(float64, float64) float64) *float64 {
		if x == nil || y == nil {
			return nil
		}
		v := keep(*x, *y)
		return &v
	}
	return Range{
		Lower: pick(a.Lower, b.Lower, func(x, y float64) float64 { return min(x, y) }),
		Upper: pick(a.Upper, b.Upper, func(x, y float64) float64 { return max(x, y) }),
	}
}

// parsePropagation maps "Semente", "Sementes e mudas", "Mudas" or "Vegetativa
// (Colmos)". A cultivar sold as seed at all is seed: the calculator applies.
func parsePropagation(raw string) (string, bool) {
	text := normalize(raw)
	switch {
	case strings.HasPrefix(text, "semente"):
		return "seed", true
	case strings.HasPrefix(text, "muda"), strings.HasPrefix(text, "vegetativa"):
		return "seedlings", true
	}
	return "", false
}

// parseFlag reads "Sim", "Sim (pré-secado)" or "Não".
func parseFlag(raw string) (bool, bool) {
	text := normalize(raw)
	switch {
	case text == "sim", strings.HasPrefix(text, "sim "):
		return true, true
	case text == "nao":
		return false, true
	}
	return false, false
}
