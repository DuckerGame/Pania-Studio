extends SceneTree
## Reads the current Pania Human models from the sibling client and writes what the office needs:
## one skinned mesh per look, with the game's own colours baked into a small atlas.
## Nothing in the client is changed.
##
## godot --path <client>/godot-game --rendering-driver opengl3_angle --audio-driver Dummy
##   --script <this file> -- --output=<absolute folder> --looks=male-scout,female-town-girl,...

const Actor = preload("res://scripts/tripo_game_actor.gd")
const SoftAnime = preload("res://scripts/tripo_soft_anime.gd")
const TownClothes = preload("res://scripts/npc_body_shape.gd")
const Wardrobe = preload("res://scripts/tripo_modular_wardrobe.gd")

const TILE := 512
const COLUMNS := 3
const ROWS := 2
## which tile of the atlas a mesh is painted from
const TILES := {"Body": 0, "Head": 0, "Shirt": 1, "Pants": 2, "Shoes": 3, "Cape": 4, "Hat": 5}

var output := ""
var wanted := PackedStringArray()
var viewport: SubViewport
var canvas: ColorRect
var painter: Shader

func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	for argument: String in OS.get_cmdline_user_args():
		if argument.begins_with("--output="):
			output = argument.trim_prefix("--output=")
		if argument.begins_with("--looks="):
			wanted = argument.trim_prefix("--looks=").split(",", false)
	if output.is_empty() or wanted.is_empty():
		printerr("missing --output or --looks")
		quit(1)
		return
	DirAccess.make_dir_recursive_absolute(output)
	for stale: String in DirAccess.get_files_at(output):
		if stale.get_extension() in ["bin", "webp", "json"]:
			DirAccess.remove_absolute(output.path_join(stale))
	painter = Shader.new()
	painter.code = painter_code()
	viewport = SubViewport.new()
	viewport.size = Vector2i(TILE * 2, TILE * 2)
	viewport.disable_3d = true
	viewport.transparent_bg = false
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	root.add_child(viewport)
	canvas = ColorRect.new()
	canvas.size = viewport.size
	viewport.add_child(canvas)

	var looks := []
	for look: String in wanted:
		var outfit := look.substr(look.find("-") + 1).replace("-", "_")
		var entry: Dictionary = await export_look(look.get_slice("-", 0).capitalize(), outfit) if Wardrobe.OUTFITS.has(outfit) else {}
		if entry.is_empty():
			printerr("not a look of the current wardrobe: ", look)
			quit(1)
			return
		looks.append(entry)
		print("exported ", entry.id, " vertices=", entry.vertices, " triangles=", entry.triangles)
	var file := FileAccess.open(output.path_join("people.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify({"version": 1, "atlas": [COLUMNS, ROWS], "looks": looks}, "\t"))
	file.close()
	quit(0)

func include_text(path: String) -> String:
	var code := FileAccess.get_file_as_string(path)
	var matcher := RegEx.create_from_string("#include \"([^\"]+)\"")
	while true:
		var hit := matcher.search(code)
		if hit == null:
			return code
		# the lighting belongs to the 3D renderer; the office lights its own scene
		var body := "" if hit.get_string(1).ends_with("anime_surface.gdshaderinc") else FileAccess.get_file_as_string(hit.get_string(1))
		code = code.substr(0, hit.get_start()) + body + code.substr(hit.get_end())
	return code

## The colour part of the game's own surface shader, painted over the UV square instead of the body.
func painter_code() -> String:
	var code := include_text("res://shaders/soft_anime.gdshader")
	code = code.substr(0, code.find("void vertex() {"))
	code = code.replace("shader_type spatial;", "shader_type canvas_item;\nrender_mode unshaded, blend_disabled;")
	code = code.replace("render_mode specular_disabled, ambient_light_disabled;", "const float eye_surface = 0.0;\nuniform bool paint_face = false;")
	for line: String in ["varying vec4 suit_sample;", "varying float face_weight;", "varying float eye_surface;"]:
		code = code.replace(line, "")
	code = code.replace("OUTPUT_IS_SRGB", "true")
	return code + """
void fragment() {
	vec3 pen = vec3(0.0, 0.0, 1.0);
	if (paint_face) {
		COLOR = vec4(face_paint(UV), 1.0);
	} else {
		vec3 painted = base_color.rgb;
		if (has_texture) {
			vec3 print_color = texture(albedo_texture, UV).rgb;
			painted *= GUILD_LINEWORK ? fabric_tones(print_color, UV) : print_color;
		}
		float lum = dot(painted, vec3(0.2126, 0.7152, 0.0722));
		vec3 pigment = painted;
		if (GUILD_LINEWORK) painted = cel_fabric(guild_color(painted, UV));
		float warm_skin = smoothstep(0.12, 0.32, lum)
			* smoothstep(0.04, 0.12, painted.r - painted.b)
			* smoothstep(0.45, 0.65, painted.g / max(painted.r, 0.001));
		vec3 clean = mix(painted, skin_color, warm_skin * skin_surface * 0.65);
		if (GUILD_LINEWORK) clean = guild_ink(clean, pigment, UV, pen);
		COLOR = vec4(clean, 1.0);
	}
}
"""

func paint(material: ShaderMaterial, face: bool) -> Image:
	var brush := ShaderMaterial.new()
	brush.shader = painter
	for uniform: Dictionary in painter.get_shader_uniform_list():
		var value: Variant = material.get_shader_parameter(uniform.name)
		if value != null:
			brush.set_shader_parameter(uniform.name, value)
	brush.set_shader_parameter("paint_face", face)
	brush.set_shader_parameter("blink_amount", 0.0)
	canvas.material = brush
	viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	await process_frame
	await RenderingServer.frame_post_draw
	var image := viewport.get_texture().get_image()
	image.convert(Image.FORMAT_RGB8)
	if not face:
		image.resize(TILE, TILE, Image.INTERPOLATE_LANCZOS)
	return image

func tile_of(part: String) -> int:
	for prefix: String in TILES:
		if part.begins_with(prefix):
			return TILES[prefix]
	return -1

func readable(texture: Texture2D) -> Image:
	if texture == null:
		return null
	var image := texture.get_image()
	if image != null and image.is_compressed():
		image.decompress()
	return image

func sample(image: Image, uv: Vector2) -> Color:
	var size := image.get_size()
	return image.get_pixel(posmod(int(floor(uv.x * size.x)), size.x), posmod(int(floor(uv.y * size.y)), size.y))

func export_look(sex: String, outfit: String) -> Dictionary:
	var id := "TripoHuman" + sex
	var human := Actor.new()
	human.character_id = id
	human.weapon = "none"
	human.appearance = Actor.dressed_appearance(id, outfit)
	root.add_child(human)
	for i in 4:
		await process_frame
	# town clothes are put on the way the maps do it
	if Wardrobe.OUTFITS[outfit].get("npc", false):
		TownClothes.wear(human, outfit)
	for i in 4:
		await process_frame
	var actor: Node3D = human.actor
	var skeleton: Skeleton3D = actor.skeleton
	# keeps the size of the rig (hers is scaled up), drops where the game has put and turned it
	var to_model: Transform3D = actor.global_transform.orthonormalized().affine_inverse() * skeleton.global_transform

	var meshes: Array[MeshInstance3D] = []
	for mesh: MeshInstance3D in actor.find_children("*", "MeshInstance3D", true, false):
		if mesh.mesh != null and mesh.is_visible_in_tree() and mesh.name != "SoftAnimeHairSeams":
			meshes.append(mesh)
	if human.appearance.shirt == "none" or meshes.is_empty():
		human.queue_free()
		return {}

	var positions := PackedFloat32Array()
	var normals := PackedFloat32Array()
	var uvs := PackedFloat32Array()
	var face_uvs := PackedFloat32Array()
	# x: how much the painted face covers the skin; for hair, how light the painted lock is
	var tones := PackedFloat32Array()
	var joints := PackedByteArray()
	var weights := PackedFloat32Array()
	var body := PackedInt32Array()
	var hair := PackedInt32Array()
	var tiles := {}
	var face_paint: ShaderMaterial
	var hair_color := Color("80513e")

	for mesh: MeshInstance3D in meshes:
		var part := String(mesh.name)
		var is_hair := part.begins_with("Hair_")
		var is_face := part == "Head" or part == "SoftAnimeEyeSurface"
		var tile := 0 if is_face else tile_of(part)
		if not is_hair and tile < 0:
			print("  left out ", part)
			continue
		var skin := mesh.skin
		if skin == null:
			print("  no skin on ", part)
			continue
		var binds: Array[Transform3D] = []
		var bones := PackedInt32Array()
		for i in skin.get_bind_count():
			var bone := skin.get_bind_bone(i)
			if not String(skin.get_bind_name(i)).is_empty():
				bone = skeleton.find_bone(skin.get_bind_name(i))
			bones.append(bone)
			binds.append(to_model * skeleton.get_bone_global_rest(bone) * skin.get_bind_pose(i))
		for surface in mesh.mesh.get_surface_count():
			var material := mesh.get_active_material(surface) as ShaderMaterial
			if material == null:
				print("  no shader on ", part)
				continue
			var paint_image: Image = null
			if is_hair:
				hair_color = material.get_shader_parameter("hair_color")
				paint_image = readable(material.get_shader_parameter("albedo_texture"))
			else:
				if not tiles.has(tile):
					tiles[tile] = await paint(material, false)
				if is_face:
					face_paint = material
			var masks: Array[Image] = []
			var slots: Variant = material.get_shader_parameter("wardrobe_slots")
			if part.begins_with("Body_") and slots != null:
				for uniform: String in Wardrobe.MASK_UNIFORMS:
					masks.append(readable(material.get_shader_parameter(uniform)))
			var arrays := mesh.mesh.surface_get_arrays(surface)
			var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
			var directions: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
			var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
			var uv2: Variant = arrays[Mesh.ARRAY_TEX_UV2]
			var colors: Variant = arrays[Mesh.ARRAY_COLOR]
			var vertex_bones: PackedInt32Array = arrays[Mesh.ARRAY_BONES]
			var vertex_weights: PackedFloat32Array = arrays[Mesh.ARRAY_WEIGHTS]
			var per := vertex_bones.size() / points.size()
			var first := positions.size() / 3
			for v in points.size():
				var strongest: Array = []
				for k in per:
					var w := vertex_weights[v * per + k]
					if w > 0.0:
						strongest.append([w, vertex_bones[v * per + k]])
				strongest.sort_custom(func(a: Array, b: Array) -> bool: return a[0] > b[0])
				strongest = strongest.slice(0, 4)
				var total := 0.0
				for pair: Array in strongest:
					total += pair[0]
				var point := Vector3.ZERO
				var direction := Vector3.ZERO
				for k in 4:
					if k < strongest.size():
						var share: float = strongest[k][0] / total
						var bind: Transform3D = binds[strongest[k][1]]
						point += bind * points[v] * share
						direction += bind.basis * directions[v] * share
						joints.append(bones[strongest[k][1]])
						weights.append(share)
					else:
						joints.append(0)
						weights.append(0.0)
				direction = direction.normalized()
				positions.append_array([point.x, point.y, point.z])
				normals.append_array([direction.x, direction.y, direction.z])
				if is_hair:
					uvs.append_array([0.0, 0.0])
					face_uvs.append_array([0.0, 0.0])
					var lock := sample(paint_image, uv[v]).get_luminance() if paint_image != null else 1.0
					tones.append(clampf(lock / maxf(0.05, float(material.get_shader_parameter("lum_ref"))), 0.0, 2.0))
				else:
					var place := Vector2(fposmod(uv[v].x, 1.0) if uv[v].x < 0.0 or uv[v].x > 1.0 else uv[v].x, fposmod(uv[v].y, 1.0) if uv[v].y < 0.0 or uv[v].y > 1.0 else uv[v].y)
					uvs.append_array([(place.x + tile % COLUMNS) / COLUMNS, (place.y + tile / COLUMNS) / ROWS])
					var on_face: bool = is_face and uv2 is PackedVector2Array and colors is PackedColorArray
					face_uvs.append_array([uv2[v].x, uv2[v].y] if on_face else [0.0, 0.0])
					tones.append(colors[v].a if on_face else 0.0)
			var order: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
			var target := hair if is_hair else body
			for t in range(0, order.size(), 3):
				if not masks.is_empty():
					var middle := (uv[order[t]] + uv[order[t + 1]] + uv[order[t + 2]]) / 3.0
					var covered := 0.0
					for channel in 3:
						if masks[channel] != null:
							covered += sample(masks[channel], middle)[channel] * slots[channel]
					if covered > 0.5:
						continue
				# Godot winds the other way round
				target.append_array([first + order[t], first + order[t + 2], first + order[t + 1]])
			if is_hair:
				hair = target
			else:
				body = target

	var name := sex.to_lower() + "-" + outfit.replace("_", "-")
	var atlas := Image.create_empty(TILE * COLUMNS, TILE * ROWS, false, Image.FORMAT_RGB8)
	atlas.fill(Color("edc1a2"))
	for tile: int in tiles:
		atlas.blit_rect(tiles[tile], Rect2i(0, 0, TILE, TILE), Vector2i(tile % COLUMNS, tile / COLUMNS) * TILE)
	atlas.save_webp(output.path_join(name + ".webp"), true, 0.92)
	var face_file := output.path_join("face-" + sex.to_lower() + ".webp")
	if face_paint != null and not FileAccess.file_exists(face_file):
		(await paint(face_paint, true)).save_webp(face_file, true, 0.95)

	var count := positions.size() / 3
	var used := {}
	for index in body:
		used[index] = true
	for index in hair:
		used[index] = true
	# leave out what the clothes hide
	var moved := PackedInt32Array()
	moved.resize(count)
	var kept := PackedInt32Array()
	for v in count:
		if used.has(v):
			moved[v] = kept.size()
			kept.append(v)
	var buffer := StreamPeerBuffer.new()
	for block: Array in [[positions, 3], [normals, 3], [uvs, 2], [face_uvs, 2], [tones, 1], [weights, 4]]:
		for v in kept:
			for k: int in block[1]:
				buffer.put_float(block[0][v * block[1] + k])
	for v in kept:
		for k in 4:
			buffer.put_u8(joints[v * 4 + k])
	for index in body:
		buffer.put_u32(moved[index])
	for index in hair:
		buffer.put_u32(moved[index])
	var file := FileAccess.open(output.path_join(name + ".bin"), FileAccess.WRITE)
	file.store_buffer(buffer.data_array)
	file.close()

	var rest := []
	for bone in skeleton.get_bone_count():
		var origin := (to_model * skeleton.get_bone_global_rest(bone)).origin
		rest.append({"name": skeleton.get_bone_name(bone), "parent": skeleton.get_bone_parent(bone), "at": [origin.x, origin.y, origin.z]})
	human.queue_free()
	await process_frame
	return {"id": name, "sex": sex.to_lower(), "outfit": outfit, "vertices": kept.size(), "triangles": (body.size() + hair.size()) / 3,
		"body": body.size(), "hair": hair.size(), "hairColor": "#" + hair_color.to_html(false), "bones": rest}
