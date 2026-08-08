package cultivar

type Species struct {
	// Stored in cultivars.species. The accepted binomial, so the data does not
	// rot as taxonomy settles. Never shown to a user.
	Value string `json:"value"`
	// Displayed. Brazilian agro and the seed bag still say Brachiaria and
	// Panicum, so this is stated per entry rather than taken from Value's first
	// word — for the two renamed genera they differ, and a group header reading
	// "Urochloa" is a name no customer recognises.
	Genus string `json:"genus"`
	Label string `json:"label"`
}

// Fixed set, not a table: the list of Brazilian forage species is small and
// stable, and a CRUD screen for it is scope nobody asked for.
var SpeciesList = []Species{
	{"Urochloa brizantha", "Brachiaria", "Brachiaria brizantha"},
	{"Urochloa decumbens", "Brachiaria", "Brachiaria decumbens"},
	{"Urochloa humidicola", "Brachiaria", "Brachiaria humidicola"},
	{"Urochloa ruziziensis", "Brachiaria", "Brachiaria ruziziensis"},
	{"Urochloa hybrida", "Brachiaria", "Brachiaria híbrida"},
	{"Megathyrsus maximus", "Panicum", "Panicum maximum"},
	{"Andropogon gayanus", "Andropogon", "Andropogon gayanus"},
	{"Cenchrus ciliaris", "Cenchrus", "Capim-buffel"},
	{"Cenchrus purpureus", "Cenchrus", "Capim-elefante"},
	{"Paspalum atratum", "Paspalum", "Paspalum atratum"},
	{"Setaria sphacelata", "Setaria", "Setaria sphacelata"},
	{"Chloris gayana", "Chloris", "Capim-rhodes"},
	{"Stylosanthes guianensis", "Stylosanthes", "Estilosantes"},
	{"Arachis pintoi", "Arachis", "Amendoim forrageiro"},
	{"Cajanus cajan", "Cajanus", "Guandu"},
	{"Macroptilium atropurpureum", "Macroptilium", "Siratro"},
	{"Pueraria phaseoloides", "Pueraria", "Kudzu tropical"},
	{"Calopogonium mucunoides", "Calopogonium", "Calopogônio"},
	{"Neonotonia wightii", "Neonotonia", "Soja perene"},
}

var speciesByValue = func() map[string]Species {
	m := make(map[string]Species, len(SpeciesList))
	for _, s := range SpeciesList {
		m[s.Value] = s
	}
	return m
}()

func IsValidSpecies(v string) bool {
	_, ok := speciesByValue[v]
	return ok
}

// Returns the zero Species when v is unknown, so a row holding a value that was
// later removed from the list degrades to "unclassified" instead of panicking.
func LookupSpecies(v string) (Species, bool) {
	s, ok := speciesByValue[v]
	return s, ok
}
