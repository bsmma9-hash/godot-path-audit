@tool
extends EditorPlugin

const Scanner = preload("scanner.gd")
var panel: VBoxContainer
var summary: Label
var results: ItemList
var filter: LineEdit
var rows := PackedStringArray()

func _enter_tree():
	panel = VBoxContainer.new()
	panel.custom_minimum_size.y = 190
	var bar := HBoxContainer.new()
	panel.add_child(bar)
	var scan := Button.new()
	scan.text = "Scan project"
	scan.pressed.connect(_scan)
	bar.add_child(scan)
	filter = LineEdit.new()
	filter.placeholder_text = "Filter by file or issue"
	filter.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	filter.text_changed.connect(_refresh)
	bar.add_child(filter)
	var copy := Button.new()
	copy.text = "Copy visible report"
	copy.pressed.connect(_copy)
	bar.add_child(copy)
	summary = Label.new()
	summary.text = "Scan to check resource paths. No files will be changed."
	panel.add_child(summary)
	results = ItemList.new()
	results.size_flags_vertical = Control.SIZE_EXPAND_FILL
	results.item_activated.connect(_reveal)
	panel.add_child(results)
	add_control_to_bottom_panel(panel, "Path Audit")

func _scan():
	var scanner := Scanner.new()
	rows.clear()
	for issue in scanner.run():
		var row := "[%s] %s:%d   %s" % [issue[0], issue[1], issue[2], issue[3]]
		if issue[4] != "":
			row += "   → " + issue[4]
		rows.append(row)
	summary.text = "%d files   /   %d references   /   %d findings     •     Double-click to locate source" % [scanner.sources.size(), scanner.references, rows.size()]
	_refresh(filter.text)

func _refresh(query: String):
	results.clear()
	for row in rows:
		if query.is_empty() or row.containsn(query):
			results.add_item(row)

func _reveal(index: int):
	var path := results.get_item_text(index).get_slice("] ", 1).get_slice("   ", 0).rsplit(":", true, 1)[0]
	EditorInterface.get_file_system_dock().navigate_to_path(path)

func _copy():
	var lines := PackedStringArray([summary.text])
	for i in results.item_count:
		lines.append(results.get_item_text(i))
	DisplayServer.clipboard_set("\n".join(lines))

func _exit_tree():
	remove_control_from_bottom_panel(panel)
	panel.queue_free()
