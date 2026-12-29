extends "res://tests/capture_apprentice_outfit.gd"
## Export the CURRENT production render, including wardrobe, palette and ink.
## Run against the sibling client; no source assets or player saves are changed.
const MapView = preload("res://scripts/map_view.gd")

func run() -> void:
	for arg: String in OS.get_cmdline_user_args():
		if arg.begins_with("--output="):
			output = arg.trim_prefix("--output=")
	if not output.is_absolute_path() or DisplayServer.get_name() == "headless":
		quit(2)
		return
	DirAccess.make_dir_recursive_absolute(output)
	create_timer(240.0).timeout.connect(func() -> void: quit(2))
	var board := SubViewport.new()
	board.size = Vector2i(2400, 1600)
	board.disable_3d = true
	board.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(board)
	var map := MapView.new()
	map.only_packs = ["terrace-scene", "shop-fronts-02"]
	map.merge_parts = true
	board.add_child(map)
	if not check(map.load_map(MapView.read_json("res://data/maps/panialand-02-terrace-town.json")), "current Lumeria map"):
		quit(2)
		return
	map.scale = Vector2(0.5, 0.5)
	map.position = Vector2(-720, -900)
	map.sort_depth()
	await settle()
	check(board.get_texture().get_image().save_png(output.path_join("lumeria.png")) == OK, "Lumeria saved")
	board.queue_free()
	await process_frame
	for sex: String in ["Male", "Female"]:
		for garment: String in ["apprentice", "mage"]:
			var human := Actor.new()
			human.character_id = "TripoHuman" + sex
			human.weapon = "none"
			human.appearance = Actor.dressed_appearance(human.character_id, garment)
			human.appearance.blink = "off"
			root.add_child(human)
			human.set_process(false)
			human.viewport.size = Vector2i(256, 320)
			human.viewport.transparent_bg = true
			human.viewport.msaa_3d = Viewport.MSAA_4X
			human.camera.size = 2.8
			var center := Vector3(0, 1.05, 0)
			human.camera.position = center + Vector3(0, 3.5, 8)
			human.camera.look_at(center)
			human.viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
			for motion: String in ["Idle_A", "Walking_A"]:
				var sheet := Image.create(256 * 8, 320, false, Image.FORMAT_RGBA8)
				for frame in 8:
					freeze(human, motion, float(frame) / 8.0)
					human.model.rotation = Vector3.ZERO
					await settle()
					var image := human.viewport.get_texture().get_image()
					image.convert(Image.FORMAT_RGBA8)
					sheet.blit_rect(image, Rect2i(0, 0, 256, 320), Vector2i(frame * 256, 0))
				var stem := "%s-%s-%s.png" % [sex.to_lower(), garment, "walk" if motion == "Walking_A" else "idle"]
				check(sheet.save_png(output.path_join(stem)) == OK, stem)
			human.queue_free()
			await process_frame
	print("PANIA_CURRENT_EXPORT checks=", checks, " failures=", failures)
	quit(0 if failures.is_empty() else 1)
