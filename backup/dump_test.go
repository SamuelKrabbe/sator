package main

import "testing"

const toc = `;
; Archive created at 2026-12-28 19:10:05 UTC
;     TOC Entries: 165
;
215; 1259 16390 TABLE public partners postgres
3580; 0 16390 TABLE DATA public partners postgres
3581; 0 16401 TABLE DATA public brands postgres
`

func TestCountTables(t *testing.T) {
	if n, err := countTables(toc); err != nil || n != 2 {
		t.Errorf("n=%d err=%v, want 2", n, err)
	}
}

func TestCountTables_RefusesADumpWithoutData(t *testing.T) {
	if _, err := countTables("; TOC Entries: 1\n215; 1259 16390 TABLE public partners postgres\n"); err == nil {
		t.Error("empty dump accepted")
	}
}
