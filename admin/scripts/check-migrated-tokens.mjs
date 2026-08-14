#!/usr/bin/env node
// Guards P5c's migrated files only. The list grows one screen at a time;
// a repo-wide check would fail on day one against the unmigrated screens.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const files = JSON.parse(readFileSync(path.join(here, 'migrated-files.json'), 'utf8'))

const SCALE_KEY = '(?:xs|sm|md|lg|xl|2xl|3xl|4xl)'
// Explicit suffix list rather than a bare `rounded\b` — `roundedTop` etc. are
// real Chakra props and a plain word-boundary after `rounded` never matches
// them (the boundary fails between `d` and `T`), so they'd pass silently.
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

// Matches the whole prop=value span — quoted string or a braced expression
// (one level of nested braces, enough for the `={{ base: "md" }}` responsive
// object shape) — so a value can be inspected as one unit regardless of
// which quote style or how many lines the attribute spans.
const RADIUS_ATTR = new RegExp(
    `\\b(?:${RADIUS_PROP})\\b\\s*=\\s*(?:"[^"]*"|'[^']*'|\\{(?:[^{}]|\\{[^{}]*\\})*\\})`,
    'g',
)
// Applied to one RADIUS_ATTR match at a time, so a responsive object mixing
// a legacy key with a valid one (`{{ base: 'md', lg: 'surface' }}`) is still
// caught on its 'md'.
const LEGACY_RADIUS_TOKEN = new RegExp(`["']${SCALE_KEY}["']`)
const PX_RADIUS_TOKEN = /["']\d+(?:px|rem)["']/

// `[:=]` catches both the JSX attribute (`fontSize="sm"`) and the object-key
// form Emotion's `css` prop takes (`css={{ fontSize: "14px" }}`).
const RAW_FONT_SIZE = /\bfontSize\s*[:=]/g
// The roles carry weight as well as size, so a hand-tuned numeric weight
// silently re-tunes one — three survived a migrated file because nothing
// here looked for them. Named weights are the theme's own vocabulary
// (`fontWeight={isActive ? 'label' : 'normal'}` is M3's active nav label),
// so only the numbers are caught.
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
// No whitespace around `=`, so this reads JSX attributes only and never a
// local like `const gap = 5`. Numeric values only: named tokens, calc strings
// and the odd approved px hairline are all deliberate and stay legal.
const SPACING_ATTR = new RegExp(
    `\\b(?:${SPACING_PROP})=(?:\\{(?:[^{}]|\\{[^{}]*\\})*\\}|"[^"]*"|'[^']*')`,
    'g',
)
const SPACING_NUMBER = /(?<![\w.$])(\d+(?:\.\d+)?)(?![\w.])/g
const SPACING_SCALE = new Set(['0', '1', '2', '3', '4', '6', '8', '12'])

// `[^>]` matches newlines too, so this already spans a multiline opening tag
// — the bug was scanning line-by-line above this regex, not the regex itself.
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
