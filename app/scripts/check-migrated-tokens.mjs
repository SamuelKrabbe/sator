#!/usr/bin/env node
// Guards P5b's migrated files only. The list grows one screen at a time;
// a repo-wide check would fail on day one against the unmigrated screens.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const files = JSON.parse(readFileSync(path.join(here, 'migrated-files.json'), 'utf8'))

const SCALE_KEY = '(?:xs|sm|md|lg|xl|2xl|3xl|4xl)'
const RADIUS_PROP = '(?:borderRadius|rounded|borderStartStartRadius|borderTopLeftRadius)'
const LEGACY_RADIUS = new RegExp(`\\b${RADIUS_PROP}\\s*=\\s*(?:"${SCALE_KEY}"|\\{\\s*["']${SCALE_KEY}["']\\s*\\})`)
// Raw px radii are the same failure wearing a number: NavigationIndicator
// carries borderRadius="16px" / "28px".
const PX_RADIUS = new RegExp(`\\b${RADIUS_PROP}\\s*=\\s*"\\d+(?:px|rem)"`)
const RAW_FONT_SIZE = /\bfontSize\s*=/
// Chakra's Heading `size` prop is a type scale under another name, and every
// unmigrated screen uses it. Matched per-line, which is enough: every current
// call site puts `<Heading` and `size=` on one line.
const HEADING_SIZE = /<Heading\b[^>]*\bsize\s*=/

const failures = []
for (const rel of files) {
    const abs = path.join(appRoot, rel)
    const lines = readFileSync(abs, 'utf8').split('\n')
    lines.forEach((line, i) => {
        const at = `${rel}:${i + 1}`
        if (LEGACY_RADIUS.test(line)) failures.push(`${at}: legacy radius — use control/surface/full: ${line.trim()}`)
        if (PX_RADIUS.test(line)) failures.push(`${at}: raw px radius — use control/surface/full: ${line.trim()}`)
        if (RAW_FONT_SIZE.test(line)) failures.push(`${at}: raw fontSize — use a textStyle role: ${line.trim()}`)
        if (HEADING_SIZE.test(line)) failures.push(`${at}: Heading size — use a textStyle role: ${line.trim()}`)
    })
}

if (failures.length) {
    console.error(`check:tokens failed in ${failures.length} place(s):\n` + failures.join('\n'))
    process.exit(1)
}
console.log(`check:tokens clean across ${files.length} migrated file(s)`)
