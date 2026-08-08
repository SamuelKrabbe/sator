package cultivar_test

import (
	"strings"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/cultivar"
)

func TestSpeciesListIsWellFormed(t *testing.T) {
	if len(cultivar.SpeciesList) == 0 {
		t.Fatal("species list is empty")
	}
	seen := map[string]bool{}
	for _, s := range cultivar.SpeciesList {
		if seen[s.Value] {
			t.Errorf("duplicate species value %q", s.Value)
		}
		seen[s.Value] = true

		if got := len(strings.Fields(s.Value)); got != 2 {
			t.Errorf("species %q has %d words, want 2", s.Value, got)
		}
		if s.Label == "" {
			t.Errorf("species %q has no label", s.Value)
		}
		if s.Genus == "" {
			t.Errorf("species %q has no genus", s.Value)
		}
		// The whole point of the Genus field: it is the trade name, which for
		// the renamed genera is NOT the first word of the accepted binomial.
		if strings.Contains(s.Genus, " ") {
			t.Errorf("genus %q must be a single word", s.Genus)
		}
	}
}

func TestRenamedGeneraDisplayTheTradeName(t *testing.T) {
	// Brazilian agro says Brachiaria and Panicum; the taxonomy says Urochloa
	// and Megathyrsus. Storing the accepted name and displaying the trade name
	// is the whole reconciliation — if these two flip, every group header in
	// app/'s cultivar select shows a name no customer recognises.
	want := map[string]string{
		"Urochloa brizantha":  "Brachiaria",
		"Urochloa decumbens":  "Brachiaria",
		"Megathyrsus maximus": "Panicum",
	}
	for _, s := range cultivar.SpeciesList {
		if w, ok := want[s.Value]; ok && s.Genus != w {
			t.Errorf("%s genus = %q, want %q", s.Value, s.Genus, w)
		}
	}
}

func TestIsValidSpecies(t *testing.T) {
	if !cultivar.IsValidSpecies("Urochloa brizantha") {
		t.Error("Urochloa brizantha should be valid")
	}
	if cultivar.IsValidSpecies("Brachiaria brizantha") {
		t.Error("a synonym must not validate — only the accepted binomial is stored")
	}
	if cultivar.IsValidSpecies("") {
		t.Error("empty string is not a species; nil means absent")
	}
}
