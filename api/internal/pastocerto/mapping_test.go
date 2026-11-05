package pastocerto

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

func sameEnd(a, b *float64) bool {
	return (a == nil && b == nil) || (a != nil && b != nil && *a == *b)
}

func show(r Range) string {
	end := func(v *float64) string {
		if v == nil {
			return "open"
		}
		return fmt.Sprintf("%g", *v)
	}
	return end(r.Lower) + "–" + end(r.Upper)
}

// As fixtures são saída do reader das páginas ao vivo em 2026-10-20.
func fixture(t *testing.T, name string) []Pair {
	t.Helper()
	raw, err := os.ReadFile("testdata/" + name + ".json")
	if err != nil {
		t.Fatal(err)
	}
	var body struct{ Pairs []Pair }
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatal(err)
	}
	return body.Pairs
}

func scaleIs(t *testing.T, field string, got *int16, want int16) {
	t.Helper()
	if got == nil || *got != want {
		t.Errorf("%s = %v, want %d", field, got, want)
	}
}

func rangeIs(t *testing.T, field string, got *RangeValue, lower, upper string) {
	t.Helper()
	if got == nil || got.Lower != lower || got.Upper != upper {
		t.Errorf("%s = %+v, want %s–%s", field, got, lower, upper)
	}
}

func TestMap_Piata(t *testing.T) {
	const url = "https://www.pastocerto.com/details/12/brs-piata"
	r, err := Map(url, fixture(t, "piata"))
	if err != nil {
		t.Fatal(err)
	}
	if r.CommonName != "BRS Piatã" || r.Cultivar != "Brachiaria brizantha cv. BRS Piatã" || r.SourceURL != url {
		t.Errorf("identity = %q / %q / %q", r.CommonName, r.Cultivar, r.SourceURL)
	}
	v := r.Values
	if v.Propagation == nil || *v.Propagation != "seed" {
		t.Errorf("propagation = %v", v.Propagation)
	}
	scaleIs(t, "fertility_requirement", v.FertilityRequirement, 3)
	scaleIs(t, "drought_tolerance", v.DroughtTolerance, 5)
	scaleIs(t, "waterlogging_tolerance", v.WaterloggingTolerance, 3)
	scaleIs(t, "cold_tolerance", v.ColdTolerance, 1)
	scaleIs(t, "spittlebug_resistance", v.SpittlebugResistance, 5)
	scaleIs(t, "ground_cover_speed", v.GroundCoverSpeed, 5)
	scaleIs(t, "desiccation_ease", v.DesiccationEase, 3)
	scaleIs(t, "shade_tolerance", v.ShadeTolerance, 3)
	scaleIs(t, "intercropping_ease", v.IntercroppingEase, 5)
	rangeIs(t, "dm_yield_t_ha_year", v.DmYieldTHaYear, "8", "20")
	rangeIs(t, "crude_protein_pct", v.CrudeProteinPct, "7", "10")
	rangeIs(t, "stocking_rate_ua_ha", v.StockingRateUaHa, "1.2", "3.3")
	rangeIs(t, "daily_gain_g", v.DailyGainG, "380", "720")
	rangeIs(t, "seeding_rate_kg_spv_ha", v.SeedingRateKgSpvHa, "4", "6")
	rangeIs(t, "target_plants_m2", v.TargetPlantsM2, "30", "50")
	rangeIs(t, "sowing_depth_cm", v.SowingDepthCm, "3", "6")
	if !v.Uses["feno"] || !v.Uses["silagem"] {
		t.Errorf("uses = %v, want feno and silagem", v.Uses)
	}
	if len(r.Missing) != 0 || len(r.Unrecognised) != 0 {
		t.Errorf("missing = %v, unrecognised = %+v; want none", r.Missing, r.Unrecognised)
	}
}

func TestMap_ALegumeLacksTheGrassFields(t *testing.T) {
	r, err := Map("https://www.pastocerto.com/details/27/belomonte", fixture(t, "belomonte"))
	if err != nil {
		t.Fatal(err)
	}
	if r.Values.Propagation == nil || *r.Values.Propagation != "seedlings" {
		t.Errorf("propagation = %v, want seedlings", r.Values.Propagation)
	}
	for _, field := range []string{"seeding_rate_kg_spv_ha", "spittlebug_resistance"} {
		if !slices.Contains(r.Missing, field) {
			t.Errorf("missing = %v, want %s in it", r.Missing, field)
		}
	}
	if r.Values.SeedingRateKgSpvHa != nil {
		t.Error("a missing field carries a value")
	}
}

func TestMap_ALegumeProteinComesFromTheSingleLabel(t *testing.T) {
	r, err := Map("https://www.pastocerto.com/details/27/belomonte", fixture(t, "belomonte"))
	if err != nil {
		t.Fatal(err)
	}
	rangeIs(t, "crude_protein_pct", r.Values.CrudeProteinPct, "16", "25")
	if slices.Contains(r.Missing, "crude_protein_pct") {
		t.Errorf("missing = %v, want no crude_protein_pct", r.Missing)
	}
}

func TestMap_ASeasonalProteinWinsOverTheSingleLabel(t *testing.T) {
	pairs := []Pair{
		{Label: labelCultivar, Value: "X"},
		{Label: labelFertility, Value: "Média"},
		{Label: labelProteinDry, Value: "7 a 8"},
		{Label: "PB (%MS)", Value: "16 a 25"},
	}
	r, err := Map("https://www.pastocerto.com/details/1/x", pairs)
	if err != nil {
		t.Fatal(err)
	}
	rangeIs(t, "crude_protein_pct", r.Values.CrudeProteinPct, "7", "8")
}

func TestMap_JoiningSeasonsKeepsAnOpenEnd(t *testing.T) {
	cases := []struct {
		name, dry, wet string
		lower, upper   string
	}{
		{"open low dry", "Até 1,0", "2,0 a 3,0", "", "3"},
		{"open high wet", "100 a 200", "Acima de 500", "100", ""},
		{"dry only passes through", "Até 1,0", "", "", "1"},
		{"wet only passes through", "", "100 a 200", "100", "200"},
		{"both closed", "1 a 2", "3 a 4", "1", "4"},
	}
	for _, c := range cases {
		pairs := []Pair{
			{Label: labelCultivar, Value: "X"},
			{Label: labelFertility, Value: "Média"},
			{Label: labelStockingDry, Value: c.dry},
			{Label: labelStockingWet, Value: c.wet},
		}
		r, err := Map("https://www.pastocerto.com/details/1/x", pairs)
		if err != nil {
			t.Fatal(err)
		}
		rangeIs(t, c.name, r.Values.StockingRateUaHa, c.lower, c.upper)
	}
}

func TestMap_ANegativeValueIsOnlyAcceptedWhereTheFieldAllowsIt(t *testing.T) {
	pairs := []Pair{
		{Label: labelCultivar, Value: "X"},
		{Label: labelFertility, Value: "Média"},
		{Label: labelGainDry, Value: "-100 a 200"},
		{Label: labelStockingDry, Value: "-1 a 2"},
		{Label: labelSowingDepth, Value: "−3"},
	}
	r, err := Map("https://www.pastocerto.com/details/1/x", pairs)
	if err != nil {
		t.Fatal(err)
	}
	rangeIs(t, "daily_gain_g", r.Values.DailyGainG, "-100", "200")
	want := []Unrecognised{
		{Field: "stocking_rate_ua_ha", Label: labelStockingDry, Value: "-1 a 2"},
		{Field: "sowing_depth_cm", Label: labelSowingDepth, Value: "−3"},
	}
	if !slices.Equal(r.Unrecognised, want) {
		t.Errorf("unrecognised = %+v, want %+v", r.Unrecognised, want)
	}
	if r.Values.StockingRateUaHa != nil || r.Values.SowingDepthCm != nil {
		t.Error("a negative value was stored in a non-negative field")
	}
}

func TestMap_EveryFixtureReadsWithoutGuessing(t *testing.T) {
	for _, name := range []string{"piata", "massai", "belomonte"} {
		r, err := Map("https://www.pastocerto.com/details/1/x", fixture(t, name))
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if len(r.Unrecognised) != 0 {
			t.Errorf("%s: unrecognised %+v", name, r.Unrecognised)
		}
	}
}

func TestMap_ARequiredLabelMissingFailsTheReadNamingIt(t *testing.T) {
	pairs := slices.DeleteFunc(fixture(t, "piata"), func(p Pair) bool { return p.Label == labelFertility })
	_, err := Map("https://www.pastocerto.com/details/12/brs-piata", pairs)
	if !errors.Is(err, myerrors.ErrPastoCertoPageUnrecognised) || !strings.Contains(err.Error(), labelFertility) {
		t.Fatalf("err = %v, want ErrPastoCertoPageUnrecognised naming %q", err, labelFertility)
	}
}

func TestMap_AnUnreadableValueIsReportedRaw(t *testing.T) {
	pairs := []Pair{
		{Label: labelCultivar, Value: "X"},
		{Label: labelFertility, Value: "Média"},
		{Label: labelDrought, Value: "Depende do solo"},
		{Label: labelProteinDry, Value: "7 a 8"},
		{Label: labelProteinWet, Value: "alta"},
		// Espaços no fim de um rótulo, como a taxa de semeadura tem no site ao vivo.
		{Label: labelSeedingRate + " ", Value: "3 a 4"},
	}
	r, err := Map("https://www.pastocerto.com/details/1/x", pairs)
	if err != nil {
		t.Fatal(err)
	}
	want := []Unrecognised{
		{Field: "drought_tolerance", Label: labelDrought, Value: "Depende do solo"},
		{Field: "crude_protein_pct", Label: labelProteinWet, Value: "alta"},
	}
	if !slices.Equal(r.Unrecognised, want) {
		t.Errorf("unrecognised = %+v, want %+v", r.Unrecognised, want)
	}
	if r.Values.DroughtTolerance != nil || r.Values.CrudeProteinPct != nil {
		t.Error("an unreadable value was filled")
	}
	rangeIs(t, "seeding_rate_kg_spv_ha", r.Values.SeedingRateKgSpvHa, "3", "4")
	if slices.Contains(r.Missing, "drought_tolerance") {
		t.Error("an unreadable field is also listed as missing")
	}
}
