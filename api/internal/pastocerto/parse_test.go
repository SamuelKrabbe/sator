package pastocerto

import "testing"

// Toda grafia abaixo foi usada pelo site ao vivo em 2026-10-20.
func TestParseScale(t *testing.T) {
	cases := map[string]int16{
		"Baixa": 1, "baixa": 1, "Baixa ": 1, "Baixo": 1, "Muito baixa": 1, "Desfavorável": 1,
		"Baixa/Média": 2, "Baixo/Médio": 2, "Média/baixa": 2, "Média a Baixa": 2, "Baixa - Intermediária": 2,
		"Média": 3, "Médio": 3, "Média ": 3, "Intermediário": 3,
		"Média / Alta": 4, "Média/Alta": 4, "Médio/alto": 4, "média/alta": 4, "Médio a Alta": 4,
		"Alta": 5, "Alto": 5, "Muito Alta": 5, "Favorável": 5, "favorável": 5,
	}
	for in, want := range cases {
		if got, ok := parseScale(in); !ok || got != want {
			t.Errorf("parseScale(%q) = %d, %v; want %d", in, got, ok, want)
		}
	}
	for _, in := range []string{"", "Sim", "Baixa/Alta", "Média (Ferrugem); Alta (demais)", "Precoce", "Alta/Média/Baixa"} {
		if got, ok := parseScale(in); ok {
			t.Errorf("parseScale(%q) = %d, want unrecognised", in, got)
		}
	}
}

func TestParseRange(t *testing.T) {
	f := func(v float64) *float64 { return &v }
	cases := []struct {
		in   string
		want Range
	}{
		{"4,0 a 6,0", Range{f(4), f(6)}},
		{"3 a 6 ", Range{f(3), f(6)}},
		{"40-60", Range{f(40), f(60)}},
		{"10-13", Range{f(10), f(13)}},
		{"20", Range{f(20), f(20)}},
		{"0,6", Range{f(0.6), f(0.6)}},
		{"18%", Range{f(18), f(18)}},
		{"580 a 1.000", Range{f(580), f(1000)}},
		{"1,2-2,0 (transição águas e seca)", Range{f(1.2), f(2)}},
		{"40-50 por m²", Range{f(40), f(50)}},
		{"30 (pastagem estabelecida e rebaixada)", Range{f(30), f(30)}},
		{"0 a 260", Range{f(0), f(260)}},
		{"Menor que 2 cm", Range{nil, f(2)}},
		{"Até 2 cm (plantio com sementes nuas= espigueta+cariópse)", Range{nil, f(2)}},
		{"> 800", Range{f(800), nil}},
		{"-100 a 200", Range{f(-100), f(200)}},
		{"-50", Range{f(-50), f(-50)}},
		{"−50 a 100", Range{f(-50), f(100)}},
		{"-100 a -20", Range{f(-100), f(-20)}},
		{"100-200", Range{f(100), f(200)}},
		{"100 - 200", Range{f(100), f(200)}},
		{"100 – 200", Range{f(100), f(200)}},
		{"100–200", Range{f(100), f(200)}},
		{"-100--50", Range{f(-100), f(-50)}},
		{"-100 - -50", Range{f(-100), f(-50)}},
		{"Até -5", Range{nil, f(-5)}},
	}
	for _, c := range cases {
		got, ok := parseRange(c.in)
		if !ok || !sameEnd(got.Lower, c.want.Lower) || !sameEnd(got.Upper, c.want.Upper) {
			t.Errorf("parseRange(%q) = %s, %v; want %s", c.in, show(got), ok, show(c.want))
		}
	}
	for _, in := range []string{
		"", "Sim", "6 a 4",
		"137 dias - Médio - 15 º Latitude S",
		"2.5 a 3",
		"1 a 2 a 3",
		"10 e 20",
		"100 a -20",
		"-5 a -10",
	} {
		if got, ok := parseRange(in); ok {
			t.Errorf("parseRange(%q) = %s, want unrecognised", in, show(got))
		}
	}
}

func TestSpan_RunsFromTheLowestEndToTheHighest(t *testing.T) {
	f := func(v float64) *float64 { return &v }
	got := span(Range{f(7), f(8)}, Range{f(9), f(10)})
	if *got.Lower != 7 || *got.Upper != 10 {
		t.Fatalf("span = %s, want 7–10", show(got))
	}
	got = span(Range{f(380), f(380)}, Range{f(590), f(720)})
	if *got.Lower != 380 || *got.Upper != 720 {
		t.Fatalf("span = %s, want 380–720", show(got))
	}
}

func TestSpan_AnOpenEndStaysOpen(t *testing.T) {
	f := func(v float64) *float64 { return &v }
	cases := []struct {
		a, b, want Range
	}{
		{Range{nil, f(1)}, Range{f(2), f(3)}, Range{nil, f(3)}},
		{Range{f(2), f(3)}, Range{nil, f(1)}, Range{nil, f(3)}},
		{Range{f(100), f(200)}, Range{f(500), nil}, Range{f(100), nil}},
		{Range{f(500), nil}, Range{f(100), f(200)}, Range{f(100), nil}},
		{Range{nil, f(2)}, Range{}, Range{}},
	}
	for _, c := range cases {
		got := span(c.a, c.b)
		if !sameEnd(got.Lower, c.want.Lower) || !sameEnd(got.Upper, c.want.Upper) {
			t.Errorf("span(%s, %s) = %s, want %s", show(c.a), show(c.b), show(got), show(c.want))
		}
	}
}

func TestParsePropagation(t *testing.T) {
	cases := map[string]string{
		"Semente": "seed", "Sementes": "seed", "Sementes e mudas": "seed",
		"Mudas": "seedlings", "Vegetativa (Colmos)": "seedlings",
	}
	for in, want := range cases {
		if got, ok := parsePropagation(in); !ok || got != want {
			t.Errorf("parsePropagation(%q) = %q, %v; want %q", in, got, ok, want)
		}
	}
	if _, ok := parsePropagation("Estolões"); ok {
		t.Error("an unknown propagation was recognised")
	}
}

func TestParseFlag(t *testing.T) {
	cases := map[string]bool{"Sim": true, "sim": true, "Sim (pré-secado)": true, "Não": false}
	for in, want := range cases {
		if got, ok := parseFlag(in); !ok || got != want {
			t.Errorf("parseFlag(%q) = %v, %v; want %v", in, got, ok, want)
		}
	}
	if _, ok := parseFlag("Simples"); ok {
		t.Error(`"Simples" read as yes`)
	}
}
