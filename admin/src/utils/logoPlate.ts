/** A arte é tinta fixa, então a placa é escolhida por entidade, não por tema. Mantido em sincronia
    à mão com os valores de image.LogoPlate da API; são dois, e só dois. */
export type LogoPlate = 'light' | 'dark'

/** Hexes fixos, não roles de tema: a amostra tem de mostrar a placa onde a arte vai de fato
    ficar, seja qual for o tema do console. */
export const PLATE_SWATCHES: { plate: LogoPlate; hex: string }[] = [
    { plate: 'light', hex: '#FFFFFF' },
    { plate: 'dark', hex: '#151A16' },
]

/** A caixa de image.ProcessLogo, para a prévia medir a arte como ela será gravada, e um logo
    gravado em resolução cheia. */
export const SAMPLE_MAX_DIM = 1024

/** Encaixa a arte numa caixa quadrada sem ampliar. Os diálogos medem o arquivo recém-escolhido,
    ao qual nenhum limite foi aplicado ainda. */
export function sampleDimensions(
    width: number,
    height: number,
    maxDim: number,
): { width: number; height: number } {
    const longest = Math.max(width, height)
    if (longest <= maxDim) return { width, height }

    const scale = maxDim / longest
    // Um lado que arredonda a zero descartaria toda a sua população de tinta, e um logotipo de uma
    // linha é exatamente o caso que este painel existe para pegar.
    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    }
}

// Abaixo disto, o pixel é o fundo transparente sobre o qual o logo foi desenhado.
const MIN_ALPHA = 16
// Separa a tinta na população que a placa clara serve e na que ela mata.
const DARK_INK_MAX_LUMINANCE = 0.25
// WCAG 2.2 AA para texto grande e gráficos, que é o que um logo é.
const AA_LARGE = 3

export function logoPlateBg(plate: string | undefined): string {
    return plate === 'dark' ? 'logoPlateDark' : 'logoPlate'
}

function channelLuminance(value: number): number {
    const v = value / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function relativeLuminance(r: number, g: number, b: number): number {
    return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b)
}

function parseHex(hex: string): [number, number, number] {
    const value = hex.replace('#', '')
    return [
        parseInt(value.slice(0, 2), 16),
        parseInt(value.slice(2, 4), 16),
        parseInt(value.slice(4, 6), 16),
    ]
}

function toHex(r: number, g: number, b: number): string {
    const pair = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase()
    return `#${pair(r)}${pair(g)}${pair(b)}`
}

export function contrastRatio(foreground: string, background: string): number {
    const fg = relativeLuminance(...parseHex(foreground))
    const bg = relativeLuminance(...parseHex(background))
    const [lighter, darker] = fg > bg ? [fg, bg] : [bg, fg]
    return (lighter + 0.05) / (darker + 0.05)
}

export interface InkAnalysis {
    inkPixels: number
    /** Cor média de cada população de tinta, ou null quando a arte não tem nenhuma. */
    darkInk: string | null
    lightInk: string | null
    /** Contraste da pior população em cada placa, para nenhuma metade sumir na média. */
    contrast: Record<LogoPlate, number>
    recommendedPlate: LogoPlate
    /** Se a placa recomendada passa no AA para toda população presente. */
    passesAA: boolean
    /** False quer dizer que o arquivo é um retângulo preenchido, que a placa escura emoldura em branco. */
    hasTransparency: boolean
}

// Totais acumulados, não lista de pixels: um array [r,g,b] por pixel de tinta custava 122MB e
// 173ms a 1024x1024, e um arquivo cru escolhido é maior ainda.
class InkPopulation {
    count = 0
    private r = 0
    private g = 0
    private b = 0

    add(r: number, g: number, b: number): void {
        this.count += 1
        this.r += r
        this.g += g
        this.b += b
    }

    mean(): string | null {
        if (this.count === 0) return null
        return toHex(this.r / this.count, this.g / this.count, this.b / this.count)
    }
}

/** Recebe RGBA cru em vez de canvas para a conta ser testável sem DOM. */
export function analyseInk(data: Uint8ClampedArray): InkAnalysis {
    const dark = new InkPopulation()
    const light = new InkPopulation()
    let hasTransparency = false

    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < MIN_ALPHA) {
            hasTransparency = true
            continue
        }
        const r = data[i]
        const g = data[i + 1]
        const b = data[i + 2]
        if (relativeLuminance(r, g, b) < DARK_INK_MAX_LUMINANCE) dark.add(r, g, b)
        else light.add(r, g, b)
    }

    const darkInk = dark.mean()
    const lightInk = light.mean()
    const populations = [darkInk, lightInk].filter((ink): ink is string => ink !== null)

    // A pior população decide: uma placa que serve uma metade e mata a outra foi o que pôs um
    // logotipo invisível em produção.
    const worstOn = (plateHex: string) =>
        populations.length === 0
            ? 0
            : Math.min(...populations.map((ink) => contrastRatio(ink, plateHex)))

    const contrast = Object.fromEntries(
        PLATE_SWATCHES.map(({ plate, hex }) => [plate, worstOn(hex)]),
    ) as Record<LogoPlate, number>
    // Empate vai para a clara: é o padrão, e trocar um logo que se lê bem nas duas é ruído.
    const recommendedPlate: LogoPlate = contrast.dark > contrast.light ? 'dark' : 'light'

    return {
        inkPixels: dark.count + light.count,
        darkInk,
        lightInk,
        contrast,
        recommendedPlate,
        passesAA: contrast[recommendedPlate] >= AA_LARGE,
        hasTransparency,
    }
}
