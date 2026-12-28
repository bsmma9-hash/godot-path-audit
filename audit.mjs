#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function audit(root) {
  const paths = new Set(), folded = new Map(), sources = [], issues = [];
  let references = 0;
  function index(dir) {
    for (const item of readdirSync(join(root,dir), {withFileTypes:true})) {
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
      const name = dir + item.name;
      if (item.isDirectory()) index(name + '/');
      if (!item.isFile()) continue;
      paths.add(name);
      const key = name.toLowerCase();
      if (!folded.has(key)) folded.set(key, []);
      folded.get(key).push(name);
      if (/\.(gd|tscn|tres|gdshader|gdshaderinc)$/.test(name) || name === 'project.godot') sources.push(name);
    }
  }
  index('');
  if (!paths.has('project.godot')) throw Error('Expected a directory containing project.godot');
  for (const files of folded.values()) {
    if (files.length > 1) issues.push({kind:'collision', file:files[0], line:1, candidates:files.slice(1)});
  }
  for (const file of sources.sort()) {
    const lines = readFileSync(join(root,file),'utf8').split(/\r?\n/);
    const script = file.endsWith('.gd'), shader = /\.gdshader(inc)?$/.test(file);
    const pattern = script ? /\b(?:preload|load)\s*\(\s*(["'])res:\/\/([^"'\n]+)\1\s*\)/g :
      shader ? /^\s*#include\s+(")res:\/\/([^"]+)"/g :
      file === 'project.godot' ? /^\s*[^;#=]+?=\s*(")\*?res:\/\/([^"]+)"/g :
      /^\s*\[ext_resource\b[^\]]*?\bpath\s*=\s*(")res:\/\/([^"]+)"/g;
    for (const [i, line] of lines.entries()) {
      if (/^\s*(;|\/\/)/.test(line)) continue;
      if (script && /^\s*#/.test(line)) continue;
      for (const match of line.matchAll(pattern)) {
        if (script && line.slice(0,match.index).includes('#')) break;
        const target = match[2].split('::')[0];
        if (!target || target.endsWith('/') || (file === 'project.godot' && !/\.[^/]+$/.test(target))) continue;
        references++;
        if (paths.has(target)) continue;
        const candidates = folded.get(target.toLowerCase()) || [];
        issues.push({kind:candidates.length?'case':'missing', file, line:i+1, target, candidates});
      }
    }
  }
  return {sources:sources.length, references, issues};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.includes('--help')) console.log('node audit.mjs [project-directory] [--json]');
    else {
      const roots = args.filter(a=>a !== '--json');
      if (roots.length > 1 || roots[0]?.startsWith('-')) throw Error('Invalid arguments. Use --help');
      const report = audit(roots[0] || '.');
      if (args.includes('--json')) console.log(JSON.stringify(report,null,2));
      else {
        for (const x of report.issues) console.log('%s:%d [%s] %s %s',x.file,x.line,x.kind,x.target || '',x.candidates.join(', '));
        console.log('%d sources, %d references, %d findings',report.sources,report.references,report.issues.length);
      }
      process.exitCode = report.issues.length ? 1 : 0;
    }
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
