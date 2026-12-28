extends SceneTree
func _initialize():
	var scanner = load("res://addons/godot_path_audit/scanner.gd").new()
	print("REPORT ", JSON.stringify(scanner.run()), " references ", scanner.references)
	quit()
