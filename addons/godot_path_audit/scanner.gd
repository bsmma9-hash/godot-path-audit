@tool
extends RefCounted

var paths := {}
var folded := {}
var sources := []
var findings := []
var references := 0

func index_dir(folder: String):
	var dir := DirAccess.open(folder)
	if dir == null:
		findings.append(["unreadable", folder, 0, "", ""])
		return
	for file in dir.get_files():
		if file.begins_with(".") or dir.is_link(file):
			continue
		var path := folder.path_join(file)
		paths[path] = true
		var key := path.to_lower()
		if folded.has(key):
			findings.append(["collision", path, 0, "", folded[key]])
		else:
			folded[key] = path
		if file.get_extension() in ["gd","tscn","tres","gdshader","gdshaderinc"] or file == "project.godot":
			sources.append(path)
	for sub in dir.get_directories():
		if not sub.begins_with(".") and not dir.is_link(sub):
			index_dir(folder.path_join(sub))

func run():
	paths.clear()
	folded.clear()
	sources.clear()
	findings.clear()
	references = 0
	index_dir("res://")
	var patterns := {
		"gd": r"""\b(?:preload|load)\s*\(\s*(["'])res://([^"'\n]+)\1\s*\)""",
		"godot": r'^\s*[^;#=]+?=\s*(")\*?res://([^"]+)"',
		"gdshader": r'^\s*#include\s+(")res://([^"]+)"',
		"tscn": r'^\s*\[ext_resource\b[^\]]*?\bpath\s*=\s*(")res://([^"]+)"'
	}
	var rules := {}
	for key in patterns:
		rules[key] = RegEx.create_from_string(patterns[key])
	rules["gdshaderinc"] = rules["gdshader"]
	rules["tres"] = rules["tscn"]
	sources.sort()
	for path in sources:
		var file := FileAccess.open(path, FileAccess.READ)
		if file == null:
			findings.append(["unreadable", path, 0, "", ""])
			continue
		var ext: String = path.get_extension()
		var regex: RegEx = rules[ext]
		var number := 0
		while not file.eof_reached():
			number += 1
			var line := file.get_line()
			if not line.contains("res://"):
				continue
			for hit in regex.search_all(line):
				if ext == "gd" and line.left(hit.get_start()).contains("#"):
					break
				var name := hit.get_string(2).get_slice("::", 0)
				if name.is_empty() or name.ends_with("/") or (ext == "godot" and name.get_extension().is_empty()):
					continue
				references += 1
				var target := "res://" + name
				if not paths.has(target):
					var candidate: String = folded.get(target.to_lower(), "")
					findings.append(["missing" if candidate.is_empty() else "case", path, number, target, candidate])
		file.close()
	return findings
