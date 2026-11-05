package cultivar

type Species struct {
	// Gravado em cultivars.species. É o binômio aceito, para o dado não apodrecer conforme
	// a taxonomia se acomoda. Nunca aparece ao usuário.
	Value string `json:"value"`
	// Declarado por entrada, não extraído do binômio: o saco de semente ainda diz
	// Brachiaria e Panicum, e um cabeçalho "Urochloa" ninguém reconhece.
	Genus string `json:"genus"`
	Label string `json:"label"`
}

// SpeciesList é um conjunto fixo, não uma tabela: as forrageiras brasileiras são poucas
// e estáveis, e uma tela de CRUD é escopo que ninguém pediu.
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

// LookupSpecies devolve o Species zero para v desconhecido, e uma linha com valor depois
// removido da lista vira "sem classificação" em vez de panic.
func LookupSpecies(v string) (Species, bool) {
	s, ok := speciesByValue[v]
	return s, ok
}
