#!/usr/bin/env node
// Regenerates docs/THIRD_PARTY_LICENSES.md from what actually ships:
// the two frontends' production npm trees and the packages the API binary
// compiles in. Dev tooling is excluded — it is never distributed.
//
// Usage: node scripts/gen-third-party-licenses.mjs

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "docs", "THIRD_PARTY_LICENSES.md");

const LICENSE_FILE = /^(LICEN[CS]E|COPYING|NOTICE)(\.\w+)?$/i;
const COPYRIGHT_LINE = /^.*copyright\s*(\(c\)|©|\d{4}).*$/im;

function readPkg(dir) {
    try {
        return JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    } catch {
        return null;
    }
}

// Some packages declare no `license` field at all but do ship a licence file;
// naming it from the text is more accurate than reporting UNKNOWN.
const LICENSE_SIGNATURES = [
    [/MIT License|Permission is hereby granted, free of charge/i, "MIT"],
    [/Apache License\s*\n?\s*Version 2\.0/i, "Apache-2.0"],
    [/ISC License|ISC\b/i, "ISC"],
    [/Redistributions in binary form/i, "BSD"],
];

function licenseOf(pkg, dir) {
    if (typeof pkg.license === "string") return pkg.license;
    if (pkg.license?.type) return pkg.license.type;
    if (Array.isArray(pkg.licenses) && pkg.licenses[0]?.type) return pkg.licenses[0].type;

    const text = licenseText(dir);
    if (text) {
        for (const [pattern, name] of LICENSE_SIGNATURES) {
            if (pattern.test(text)) return `${name} (from licence file)`;
        }
    }
    return "UNKNOWN";
}

function licenseText(dir) {
    let entries;
    try {
        entries = readdirSync(dir);
    } catch {
        return null;
    }
    for (const name of entries) {
        if (!LICENSE_FILE.test(name)) continue;
        try {
            return readFileSync(join(dir, name), "utf8");
        } catch {
            /* unreadable — try the next candidate */
        }
    }
    return null;
}

// The copyright line is the part MIT and BSD actually require us to carry.
function copyrightOf(dir) {
    let entries;
    try {
        entries = readdirSync(dir);
    } catch {
        return null;
    }
    for (const name of entries) {
        if (!LICENSE_FILE.test(name)) continue;
        try {
            const match = readFileSync(join(dir, name), "utf8").match(COPYRIGHT_LINE);
            if (match) return match[0].trim();
        } catch {
            /* unreadable licence file — fall through to the next candidate */
        }
    }
    return null;
}

function npmProduction(appDir) {
    // --long carries each node's real install path; nested (unhoisted) packages
    // are not under the top-level node_modules and would otherwise be missed.
    const raw = execFileSync(
        "npm",
        ["ls", "--omit=dev", "--all", "--json", "--long"],
        { cwd: join(ROOT, appDir), encoding: "utf8", maxBuffer: 128 * 1024 * 1024 },
    );
    const seen = new Map();
    (function walk(node) {
        for (const [name, dep] of Object.entries(node.dependencies ?? {})) {
            const key = `${name}@${dep.version}`;
            if (!seen.has(key) && dep.version) {
                const dir = dep.path ?? join(ROOT, appDir, "node_modules", name);
                const pkg = readPkg(dir);
                seen.set(key, {
                    name,
                    version: dep.version,
                    license: pkg ? licenseOf(pkg, dir) : "UNKNOWN",
                    copyright: copyrightOf(dir),
                });
            }
            walk(dep);
        }
    })(JSON.parse(raw));
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Only modules the API binary links, not the whole module graph.
function goModules() {
    const out = execFileSync(
        "go",
        ["list", "-deps", "-f", "{{with .Module}}{{.Path}} {{.Version}}{{end}}", "./cmd/api"],
        { cwd: join(ROOT, "api"), encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    );
    const seen = new Map();
    for (const line of out.split("\n")) {
        const [path, version] = line.trim().split(" ");
        if (!path || !version) continue;
        if (path === "github.com/SamuelKrabbe/calculadora-spv/back") continue;
        seen.set(path, { name: path, version });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function table(rows, withCopyright) {
    const head = withCopyright
        ? "| Package | Version | Licence | Copyright |\n| --- | --- | --- | --- |"
        : "| Module | Version |\n| --- | --- |";
    const body = rows
        .map((r) =>
            withCopyright
                ? `| \`${r.name}\` | ${r.version} | ${r.license} | ${r.copyright ? r.copyright.replace(/\|/g, "\\|") : "—"} |`
                : `| \`${r.name}\` | ${r.version} |`,
        )
        .join("\n");
    return `${head}\n${body}`;
}

function summarise(rows) {
    const counts = {};
    for (const r of rows) counts[r.license] = (counts[r.license] ?? 0) + 1;
    return Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([licence, n]) => `${licence} (${n})`)
        .join(", ");
}

const app = npmProduction("app");
const admin = npmProduction("admin");
const api = goModules();

const doc = `# Third-party software

Sator incorporates the open-source components listed below. Each remains under
its own licence and its own copyright; nothing here is covered by the Sator
licence in \`/LICENSE\`.

**This file is generated — do not edit it by hand.** Regenerate after any
dependency change:

\`\`\`sh
node scripts/gen-third-party-licenses.mjs
\`\`\`

Only production dependencies are listed. Build and test tooling is not
distributed and carries no attribution obligation. A dash in the copyright
column means the package ships no licence file with a parseable copyright line;
the licence named still governs it.

Generated ${new Date().toISOString().slice(0, 10)}.

---

## Customer application (\`app/\`)

${summarise(app)} — ${app.length} packages.

${table(app, true)}

---

## Staff console (\`admin/\`)

${summarise(admin)} — ${admin.length} packages.

${table(admin, true)}

---

## API (\`api/\`)

Go modules linked into the server binary. Each is distributed under the licence
in its own repository; the great majority are BSD-3-Clause, MIT or Apache-2.0.

${api.length} modules.

${table(api, false)}
`;

writeFileSync(OUT, doc);
console.log(
    `wrote ${OUT}\n  app:   ${app.length} packages\n  admin: ${admin.length} packages\n  api:   ${api.length} modules`,
);
