package negotiation

import (
	"encoding/csv"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

// O Excel em pt-BR separa por ';' e precisa do BOM para ler acentos em UTF-8.
func writeCSV(w io.Writer, header []string, records [][]string) error {
	if _, err := io.WriteString(w, "\xEF\xBB\xBF"); err != nil {
		return err
	}
	cw := csv.NewWriter(w)
	cw.Comma = ';'
	cw.UseCRLF = true
	if err := cw.Write(header); err != nil {
		return err
	}
	for _, rec := range records {
		if err := cw.Write(rec); err != nil {
			return err
		}
	}
	cw.Flush()
	return cw.Error()
}

// Nomes de cliente vêm digitados pelos clientes dos vendedores; um caractere de fórmula no início
// rodaria na planilha que abre a exportação, então é neutralizado com um apóstrofo.
func csvText(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

func csvNumber(v float64) string {
	return strings.Replace(strconv.FormatFloat(v, 'f', -1, 64), ".", ",", 1)
}

var labelsPT = map[string]string{
	kindCalculation: "Cálculo", kindComparison: "Comparação",
	deliveryShared: "Compartilhado", deliveryDownload: "Baixado", deliveryCopied: "Copiado",
	formatPDF: "PDF", formatSummary: "Resumo",
}

// Os valores codificados ficam em inglês na API; só a planilha é lida por uma pessoa.
func labelPT(code string) string {
	if l, ok := labelsPT[code]; ok {
		return l
	}
	return code
}

var exportHeader = []string{
	"Data", "Tipo", "Entrega", "Formato", "Envios", "Último envio", "Cliente", "Fazenda", "Parceiro", "Marca", "Código",
	"Cidade", "UF", "Item", "Cultivar", "Padrão", "Plantio", "Quantidade",
	"Área (ha)", "Volume (kg)", "Valor", "Moeda",
}

const csvDateTime = "2006-01-02 15:04"

var brasilia = loadBrasilia()

// O Brasil não tem horário de verão desde 2019, então um offset fixo é um fallback seguro
// onde falta a base de fusos.
func loadBrasilia() *time.Location {
	if loc, err := time.LoadLocation("America/Sao_Paulo"); err == nil {
		return loc
	}
	return time.FixedZone("BRT", -3*60*60)
}

func exportRecords(rows []sqlc.ListNegotiationExportRowsRow) [][]string {
	out := make([][]string, len(rows))
	for i, r := range rows {
		area := ""
		if r.HasArea {
			area = csvNumber(r.AreaHa)
		}
		out[i] = []string{
			r.DeliveredAt.In(brasilia).Format(csvDateTime),
			labelPT(r.Kind), labelPT(r.Delivery), labelPT(r.Format),
			strconv.FormatInt(r.Sends, 10), r.LastDeliveredAt.In(brasilia).Format(csvDateTime),
			csvText(r.ClientName), csvText(r.FarmName),
			csvText(r.PartnerName), csvText(r.BrandName), csvText(r.Code),
			csvText(r.SellerCity), csvText(r.SellerState),
			strconv.Itoa(int(r.Position) + 1),
			csvText(r.CultivarName), csvText(r.StandardName),
			csvText(r.PlantationMethod), csvText(r.QuantityMode),
			area, csvNumber(r.VolumeKg), csvNumber(r.Value), r.Currency,
		}
	}
	return out
}
