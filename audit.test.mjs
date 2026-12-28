import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { audit } from './audit.mjs';

function fixture(t, entries) {
  const root = mkdtempSync(join(tmpdir(),'godot-audit-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for (const [name,data] of Object.entries({'project.godot':'',...entries})) {
    mkdirSync(dirname(join(root,name)),{recursive:true});
    writeFileSync(join(root,name),data);
  }
  return root;
}
test('broken startup scene points to the right line',t=>{
  const root=fixture(t,{'project.godot':'run/main_scene="res://start.tscn"','start.tscn':'[gd_scene]\n[ext_resource path="res://lost.gd" id="1"]'});
  assert.deepEqual(audit(root).issues,[{kind:'missing',file:'start.tscn',line:2,target:'lost.gd',candidates:[]}]);
});
test('case mismatch even on Windows',t=>{
  const root=fixture(t,{'art/Icon.png':'','a.gd':'var tex = preload("res://Art/icon.png")'});
  assert.deepEqual(audit(root).issues[0].candidates,['art/Icon.png']);
});
test('skip comments, generated files and dynamic paths',t=>{
  const root=fixture(t,{'a.gd':'# load("res://x")\nload("res://" + name)\npass # preload("res://bad")','.godot/b.gd':'load("res://bad")'});
  assert.equal(audit(root).references,0);
});
test('autoloader, resource, include and script',t=>{
  const root=fixture(t,{'project.godot':'Bus="*res://bus.gd"','bus.gd':"load('res://a.tres')",'a.tres':'[ext_resource path="res://s.gdshader"]','s.gdshader':'#include "res://a.gdshaderinc"','a.gdshaderinc':''});
  assert.deepEqual(audit(root),{sources:5,references:4,issues:[]});
});
test('CLI reports JSON and returns distinct statuses',t=>{
  const root=fixture(t,{'a.gd':'load("res://lost")'});
  const run=dir=>spawnSync(process.execPath,['audit.mjs',dir,'--json'],{encoding:'utf8'});
  assert.equal(run(root).status,1);
  assert.equal(JSON.parse(run(root).stdout).issues.length,1);
  assert.equal(run(join(root,'absent')).status,2);
  writeFileSync(join(root,'lost'),'');
  assert.equal(run(root).status,0);
});
test('case collisions on case-sensitive filesystems',t=>{
  const root=fixture(t,{'A.gd':'','a.gd':''});
  if (audit(root).sources===2) return t.skip('case-insensitive filesystem');
  assert.equal(audit(root).issues[0].kind,'collision');
});
test('Godot and Node agree on a broken scene and capitalization', {skip: !process.env.GODOT_BIN}, async t=>{
  const {cpSync}=await import('node:fs');
  const root=fixture(t,{'project.godot':'config_version=5','icon.png':'','start.tscn':'[gd_scene]\n[ext_resource path="res://lost.gd" id="1"]','read.gd':'var tex = load("res://Icon.png")'});
  cpSync('addons',join(root,'addons'),{recursive:true});
  cpSync('tests/check.gd',join(root,'check.gd'));
  const run=spawnSync(process.env.GODOT_BIN,['--headless','--path',root,'--script','check.gd','--quit-after','2'],{encoding:'utf8',timeout:15000});
  assert.equal(run.status,0,run.stderr);
  const report=run.stdout.match(/REPORT (.*) references (\d+)/);
  assert.ok(report,run.stderr);
  const cli=audit(root);
  assert.equal(cli.issues.length,2);
  assert.equal(Number(report[2]),cli.references);
  assert.deepEqual(JSON.parse(report[1]),cli.issues.map(x=>[x.kind,'res://'+x.file,x.line,'res://'+x.target,x.candidates.length?'res://'+x.candidates[0]:'']));
});
