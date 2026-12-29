#!/usr/bin/env node
// Link this monorepo's packages into the sandbox app (../file-next-test by
// default) so local changes can be tested there.
//   node scripts/link-local.mjs [unlink] [sandboxPath]
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(process.argv[3] ?? join(root, '..', 'vryzel-quote'));
const unlink = process.argv[2] === 'unlink';

const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

if (!existsSync(join(target, 'package.json'))) {
  console.error(
    `Sandbox project not found: ${target}\nPass its path as the last argument.`
  );
  process.exit(1);
}

const manifest = readJson(join(target, 'package.json'));
const deps = { ...manifest.dependencies, ...manifest.devDependencies };
const pkgs = readdirSync(join(root, 'packages'), { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => {
    const dir = join(root, 'packages', d.name);
    return { dir, name: readJson(join(dir, 'package.json')).name };
  })
  .filter(p => deps[p.name]);

if (pkgs.length === 0) {
  console.error(`None of this repo's packages is a dependency of ${target}`);
  process.exit(1);
}

// pnpm aborts the whole link with ERR_PNPM_UNUSED_PATCH once the patched
// version leaves the graph, so catch it before pnpm does.
const patchSources = [];
const workspaceFile = join(target, 'pnpm-workspace.yaml');
if (existsSync(workspaceFile)) {
  const block = readFileSync(workspaceFile, 'utf8')
    .split(/^patchedDependencies:/m)[1]
    ?.split(/^\S/m)[0];
  if (block) patchSources.push(block);
}
if (manifest.pnpm?.patchedDependencies) {
  patchSources.push(Object.keys(manifest.pnpm.patchedDependencies).join('\n'));
}
const patched = pkgs.filter(p =>
  patchSources.some(text => new RegExp(`${p.name}@\\d`).test(text)),
);
if (patched.length > 0) {
  console.error(
    `${target} patches ${patched.map(p => p.name).join(', ')}, so linking the local build would leave the patch unused and abort the install.\n` +
      'Merge the patched code into this repo (and publish) or drop the patch before linking.'
  );
  process.exit(1);
}

// `pnpm link` writes `link:` overrides. Those symlinks resolve peers from
// this repo (React 18), not from the app (React 19). `file:` installs the
// local package into the app graph, so peers come from the app.
const stateFile = join(target, 'node_modules', '.file-next-link.json');
const fileSpec = pkg => {
  const rel = relative(target, pkg.dir).split(sep).join('/');
  return `file:${rel.startsWith('.') ? rel : `./${rel}`}`;
};

const readState = () =>
  existsSync(stateFile) ? readJson(stateFile) : {};

const writeSpecs = specs => {
  const pkgPath = join(target, 'package.json');
  let text = readFileSync(pkgPath, 'utf8');
  for (const [name, spec] of Object.entries(specs)) {
    const re = new RegExp(`("${name.replaceAll('/', '\\/')}":\\s*")([^"]+)(")`);
    if (!re.test(text)) {
      throw new Error(`Could not find ${name} in ${pkgPath}`);
    }
    text = text.replace(re, `$1${spec}$3`);
  }
  writeFileSync(pkgPath, text);
};

const stripOurOverrides = names => {
  const yamlPath = join(target, 'pnpm-workspace.yaml');
  if (!existsSync(yamlPath)) return;
  const namesSet = new Set(names);
  const lines = readFileSync(yamlPath, 'utf8').split('\n');
  const out = [];
  let inOverrides = false;
  let kept = false;
  for (const line of lines) {
    if (/^overrides:/.test(line)) {
      inOverrides = true;
      kept = false;
      out.push(line);
      continue;
    }
    if (!inOverrides) {
      out.push(line);
      continue;
    }
    if (line.trim() !== '' && /^\S/.test(line)) {
      inOverrides = false;
      if (!kept) out.pop();
      out.push(line);
      continue;
    }
    const key = line.match(/['"]([^'"]+)['"]/)?.[1];
    if (key && namesSet.has(key)) continue;
    if (line.trim() === '') continue;
    kept = true;
    out.push(line);
  }
  if (inOverrides && !kept && out.at(-1)?.startsWith('overrides:')) out.pop();
  writeFileSync(yamlPath, `${out.join('\n').replace(/\n+$/, '')}\n`);
};

if (unlink) {
  const saved = readState();
  if (Object.keys(saved).length === 0) {
    console.error(`No saved specifiers in ${stateFile}. Refusing to guess versions.`);
    process.exit(1);
  }
  writeSpecs(saved);
  stripOurOverrides(pkgs.map(p => p.name));
  run('pnpm install', target);
} else {
  const saved = readState();
  const next = {};
  for (const pkg of pkgs) {
    const current = deps[pkg.name];
    if (current && !String(current).startsWith('file:') && !saved[pkg.name]) {
      saved[pkg.name] = current;
    }
    next[pkg.name] = fileSpec(pkg);
  }
  mkdirSync(dirname(stateFile), { recursive: true });
  writeFileSync(stateFile, `${JSON.stringify(saved, null, 2)}\n`);
  writeSpecs(next);
  stripOurOverrides(pkgs.map(p => p.name));
  run('pnpm -r --filter "./packages/*" build', root);
  run('pnpm install', target);
}

console.log(
  unlink
    ? `Restored published packages in ${target}`
    : `Linked ${pkgs.map(p => p.name).join(', ')} into ${target}\nRebuild while editing: pnpm --filter "./packages/*" build`
);
