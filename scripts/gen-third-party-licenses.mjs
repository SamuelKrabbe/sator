#!/usr/bin/env node
// Gera docs/THIRD_PARTY_LICENSES.md do que é distribuído: produção dos dois frontends
// e módulos da API; tooling de dev nunca sai. Uso: node scripts/gen-third-party-licenses.mjs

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

// Alguns pacotes não declaram `license` mas trazem o arquivo de licença; nomeá-la
// pelo texto é mais exato que reportar UNKNOWN.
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
            /* ilegível: tenta o próximo candidato */
        }
    }
    return null;
}

// A linha de copyright é o que MIT e BSD de fato exigem que carreguemos.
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
            /* arquivo de licença ilegível: segue para o próximo candidato */
        }
    }
    return null;
}

function npmProduction(appDir) {
    // --long traz o caminho real de cada nó; pacotes aninhados (não içados) ficam fora
    // do node_modules raiz e, sem isso, escapariam.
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

// Só os módulos que o binário da API linka, não o grafo inteiro.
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
        ? "| Pacote | Versão | Licença | Copyright |\n| --- | --- | --- | --- |"
        : "| Módulo | Versão |\n| --- | --- |";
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

const doc = `# Software de terceiros

O Sator incorpora os componentes de código aberto listados abaixo. Cada um segue
sob a própria licença e o próprio copyright; nada aqui é coberto pela licença do
Sator em \`/LICENSE\`.

**Este arquivo é gerado; não o edite à mão.** Gere de novo após qualquer mudança
de dependência:

\`\`\`sh
node scripts/gen-third-party-licenses.mjs
\`\`\`

Só dependências de produção são listadas. Ferramentas de build e teste não são
distribuídas e não exigem atribuição. Um traço na coluna de copyright significa
que o pacote não traz arquivo de licença com linha de copyright legível; a
licença indicada continua valendo.

Gerado em ${new Date().toISOString().slice(0, 10)}.

---

## Aplicação do cliente (\`app/\`)

${summarise(app)} — ${app.length} pacotes.

${table(app, true)}

---

## Console da equipe (\`admin/\`)

${summarise(admin)} — ${admin.length} pacotes.

${table(admin, true)}

---

## API (\`api/\`)

Módulos Go linkados no binário do servidor. Cada um é distribuído sob a licença
do próprio repositório; a grande maioria é BSD-3-Clause, MIT ou Apache-2.0.

${api.length} módulos.

${table(api, false)}
`;

writeFileSync(OUT, doc);
console.log(
    `wrote ${OUT}\n  app:   ${app.length} packages\n  admin: ${admin.length} packages\n  api:   ${api.length} modules`,
);
