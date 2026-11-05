#!/usr/bin/env node
// Guarda só os arquivos migrados, cuja lista cresce uma tela por vez: um check no repositório
// inteiro falharia de cara nas telas ainda não migradas.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const files = JSON.parse(readFileSync(path.join(here, 'migrated-files.json'), 'utf8'))

const SCALE_KEY = '(?:xs|sm|md|lg|xl|2xl|3xl|4xl)'
// Sufixos explícitos em vez de `rounded\b`: o limite de palavra falha entre `d` e `T`, então
// `roundedTop` e afins, props reais do Chakra, passariam em silêncio.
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

// Casa o par prop=valor inteiro, string ou expressão entre chaves (um nível de aninhamento basta
// para `={{ base: "md" }}`), para inspecionar o valor como unidade em qualquer aspas ou linhas.
const RADIUS_ATTR = new RegExp(
    `\\b(?:${RADIUS_PROP})\\b\\s*=\\s*(?:"[^"]*"|'[^']*'|\\{(?:[^{}]|\\{[^{}]*\\})*\\})`,
    'g',
)
// Aplicado a um match de RADIUS_ATTR por vez, então um objeto responsivo que mistura chave antiga
// e válida (`{{ base: 'md', lg: 'surface' }}`) ainda é pego no 'md'.
const LEGACY_RADIUS_TOKEN = new RegExp(`["']${SCALE_KEY}["']`)
const PX_RADIUS_TOKEN = /["']\d+(?:px|rem)["']/

// `[:=]` pega o atributo JSX (`fontSize="sm"`) e a chave de objeto do prop `css` do Emotion.
const RAW_FONT_SIZE = /\bfontSize\s*[:=]/g
// Os papéis definem peso além de tamanho, e um peso numérico manual os reajusta em silêncio
// (três passaram num arquivo migrado). Pesos nomeados são do tema, então só números são pegos.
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
// Sem espaço em volta do `=`, lê só atributos JSX e nunca `const gap = 5`. Só valores numéricos:
// tokens nomeados, strings calc e o raro hairline em px aprovado são deliberados.
const SPACING_ATTR = new RegExp(
    `\\b(?:${SPACING_PROP})=(?:\\{(?:[^{}]|\\{[^{}]*\\})*\\}|"[^"]*"|'[^']*')`,
    'g',
)
const SPACING_NUMBER = /(?<![\w.$])(\d+(?:\.\d+)?)(?![\w.])/g
const SPACING_SCALE = new Set(['0', '1', '2', '3', '4', '6', '8', '12'])

// `[^>]` também casa quebra de linha, então já cobre tag de abertura multilinha; o bug era ler
// linha a linha antes desta regex, não a regex.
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
