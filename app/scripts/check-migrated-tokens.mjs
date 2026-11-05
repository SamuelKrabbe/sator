#!/usr/bin/env node
// Só guarda os arquivos migrados: a lista cresce uma tela por vez, e um check do
// repositório inteiro falharia de cara nas telas não migradas.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const files = JSON.parse(readFileSync(path.join(here, 'migrated-files.json'), 'utf8'))

const SCALE_KEY = '(?:xs|sm|md|lg|xl|2xl|3xl|4xl)'
// Lista explícita de sufixos, não `rounded\b`: entre `d` e `T` não há fronteira de
// palavra, então `roundedTop` e afins são props reais que passariam em silêncio.
const RADIUS_PROP = [
    'borderRadius',
    'rounded',
    'roundedTop', 'roundedBottom', 'roundedStart', 'roundedEnd', 'roundedLeft', 'roundedRight',
    'roundedTopLeft', 'roundedTopRight', 'roundedBottomLeft', 'roundedBottomRight',
    'roundedStartStart', 'roundedStartEnd', 'roundedEndStart', 'roundedEndEnd',
    'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius',
    'borderStartStartRadius', 'borderStartEndRadius', 'borderEndStartRadius', 'borderEndEndRadius',
    'borderTopRadius', 'borderBottomRadius', 'borderLeftRadius', 'borderRightRadius',
    'borderStartRadius', 'borderEndRadius', 'borderInlineStartRadius', 'borderInlineEndRadius',
].join('|')

// Casa o trecho prop=valor inteiro (string ou expressão entre chaves, com um nível
// aninhado para `={{ base: "md" }}`), seja qual for a aspa ou o número de linhas.
const RADIUS_ATTR = new RegExp(
    `\\b(?:${RADIUS_PROP})\\b\\s*=\\s*(?:"[^"]*"|'[^']*'|\\{(?:[^{}]|\\{[^{}]*\\})*\\})`,
    'g',
)
// Aplicado a um match de RADIUS_ATTR por vez, para um objeto responsivo que mistura
// chave legada e válida (`{{ base: 'md', lg: 'surface' }}`) ainda cair no 'md'.
const LEGACY_RADIUS_TOKEN = new RegExp(`["']${SCALE_KEY}["']`)
const PX_RADIUS_TOKEN = /["']\d+(?:px|rem)["']/

// `[:=]` pega o atributo JSX (`fontSize="sm"`) e a chave de objeto do `css` do
// Emotion (`css={{ fontSize: "14px" }}`).
const RAW_FONT_SIZE = /\bfontSize\s*[:=]/g
// Os papéis definem peso além de tamanho, e um peso numérico à mão reajusta um em
// silêncio. Pesos nomeados (`'label'`, `'normal'`) são do tema; só números caem.
const RAW_FONT_WEIGHT = /\bfontWeight\s*[:=]\s*\{?\s*["']?\d{3}["']?/g

const SPACING_PROP = [
    'gap', 'rowGap', 'columnGap', 'gapX', 'gapY', 'spaceX', 'spaceY',
    'p', 'px', 'py', 'pt', 'pb', 'pl', 'pr', 'ps', 'pe',
    'padding', 'paddingX', 'paddingY', 'paddingTop', 'paddingBottom',
    'paddingLeft', 'paddingRight', 'paddingStart', 'paddingEnd',
    'paddingInline', 'paddingBlock',
    'm', 'mx', 'my', 'mt', 'mb', 'ml', 'mr', 'ms', 'me',
    'margin', 'marginX', 'marginY', 'marginTop', 'marginBottom',
    'marginLeft', 'marginRight', 'marginStart', 'marginEnd',
    'marginInline', 'marginBlock',
].join('|')
// Sem espaço em volta do `=`: só lê atributos JSX, nunca `const gap = 5`. Só valores
// numéricos; tokens nomeados, calc e o hairline em px aprovado são deliberados.
const SPACING_ATTR = new RegExp(
    `\\b(?:${SPACING_PROP})=(?:\\{(?:[^{}]|\\{[^{}]*\\})*\\}|"[^"]*"|'[^']*')`,
    'g',
)
const SPACING_NUMBER = /(?<![\w.$])(\d+(?:\.\d+)?)(?![\w.])/g
const SPACING_SCALE = new Set(['0', '1', '2', '3', '4', '6', '8', '12'])

// `[^>]` também casa quebra de linha, então já cobre uma tag de abertura multilinha.
const HEADING_TAG = /<Heading\b[^>]*>/g
const HEADING_SIZE_INNER = /\bsize\s*=/

function lineAt(content, index) {
    return content.slice(0, index).split('\n').length
}

const failures = []
for (const rel of files) {
    const abs = path.join(appRoot, rel)
    const content = readFileSync(abs, 'utf8')
    const lines = content.split('\n')

    for (const m of content.matchAll(RADIUS_ATTR)) {
        const line = lineAt(content, m.index)
        const at = `${rel}:${line}`
        const text = lines[line - 1].trim()
        if (LEGACY_RADIUS_TOKEN.test(m[0])) failures.push(`${at}: legacy radius — use control/surface/full: ${text}`)
        if (PX_RADIUS_TOKEN.test(m[0])) failures.push(`${at}: raw px radius — use control/surface/full: ${text}`)
    }

    for (const m of content.matchAll(RAW_FONT_SIZE)) {
        const line = lineAt(content, m.index)
        failures.push(`${rel}:${line}: raw fontSize — use a textStyle role: ${lines[line - 1].trim()}`)
    }

    for (const m of content.matchAll(RAW_FONT_WEIGHT)) {
        const line = lineAt(content, m.index)
        failures.push(`${rel}:${line}: hand-tuned fontWeight — use a textStyle role: ${lines[line - 1].trim()}`)
    }

    for (const m of content.matchAll(SPACING_ATTR)) {
        for (const n of m[0].matchAll(SPACING_NUMBER)) {
            if (SPACING_SCALE.has(n[1])) continue
            const line = lineAt(content, m.index)
            failures.push(`${rel}:${line}: off-scale spacing ${n[1]} — use 1/2/3/4/6/8/12 or gutter/stack/section: ${lines[line - 1].trim()}`)
        }
    }

    for (const m of content.matchAll(HEADING_TAG)) {
        const sizeMatch = HEADING_SIZE_INNER.exec(m[0])
        if (!sizeMatch) continue
        const line = lineAt(content, m.index + sizeMatch.index)
        failures.push(`${rel}:${line}: Heading size — use a textStyle role: ${lines[line - 1].trim()}`)
    }
}

if (failures.length) {
    console.error(`check:tokens failed in ${failures.length} place(s):\n` + failures.join('\n'))
    process.exit(1)
}
console.log(`check:tokens clean across ${files.length} migrated file(s)`)
