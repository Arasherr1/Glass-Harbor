"""Invoked by the launcher inside a dedicated UE5 editor process."""

import json
import os
from pathlib import Path

import unreal


def vector(values):
    return unreal.Vector(*map(float, values))


def spawn(actors, kind, name, position, pitch=0, yaw=0, tags=()):
    xyz = vector(position)
    rot = unreal.Rotator(roll=0.0, pitch=float(pitch), yaw=float(yaw))
    actor = actors.spawn_actor_from_class(kind, xyz, rot)
    if actor is None:
        raise RuntimeError(f"Could not create {name}")
    actor.set_actor_label(name)
    actor.set_actor_location(xyz, False, True)
    actor.set_actor_rotation(rot, True)
    actor.set_editor_property("tags", [unreal.Name(t) for t in tags])
    return actor


def build_map(path, layout, meshes):
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        raise RuntimeError(f"Refusing to overwrite an existing level: {path}")
    if not levels.new_level(path, False):
        raise RuntimeError(f"Could not create {path}")
    for shape in layout["shapes"]:
        tags = list(shape.get("tags", []))
        if shape["name"].startswith("Crowd_"):
            tags.append("GH_Crowd")
        actor = spawn(actors, unreal.StaticMeshActor, shape["name"], shape["center"], tags=tags)
        component = actor.get_component_by_class(unreal.StaticMeshComponent)
        component.set_mobility(unreal.ComponentMobility.MOVABLE)
        mesh = meshes[shape["mesh"]]
        if not component.set_static_mesh(mesh) and component.get_editor_property("static_mesh") != mesh:
            raise RuntimeError(f"Mesh assignment failed for {shape['name']}")
        actor.set_actor_scale3d(vector(length/100 for length in shape["size"]))
        if shape.get("hidden"):
            actor.set_actor_hidden_in_game(True)
        component.set_collision_profile_name(shape.get("collision", "BlockAll"))
        if not shape.get("movable"):
            component.set_mobility(unreal.ComponentMobility.STATIC)

    spawn(actors, unreal.PlayerStart, "PlayerStart", layout["points"]["Start"])
    for key, point in layout["points"].items():
        spawn(actors, unreal.TargetPoint, "Point_" + key, point, tags=["GH_Point", key])
    for key, pose in layout["cameras"].items():
        camera = spawn(actors, unreal.CameraActor, "Camera_" + key, pose[:3],
                       pose[3], pose[4], tags=["GH_Camera", key])
        component = camera.get_component_by_class(unreal.CameraComponent)
        component.set_editor_property("field_of_view", 90.0)
        component.set_editor_property("constrain_aspect_ratio", False)

    sun = spawn(actors, unreal.DirectionalLight, "Key", (0, 0, 1500), -62, 35)
    key = sun.get_component_by_class(unreal.DirectionalLightComponent)
    key.set_mobility(unreal.ComponentMobility.MOVABLE)
    if "sun_shadows" in layout:
        key.set_editor_property("cast_shadows", layout["sun_shadows"])
    key.set_intensity(3.0)
    for i, data in enumerate(layout["lights"]):
        lamp = spawn(actors, unreal.PointLight, f"Lamp_{i}", data["center"])
        comp = lamp.get_component_by_class(unreal.PointLightComponent)
        comp.set_mobility(unreal.ComponentMobility.MOVABLE)
        comp.set_editor_property("cast_shadows", False)
        comp.set_editor_property("attenuation_radius", float(data["radius"]))
        comp.set_light_color(unreal.LinearColor(*data["color"], 1.0))
        comp.set_intensity(float(data["intensity"]))

    actors.set_selected_level_actors([])
    if not levels.save_current_level():
        raise RuntimeError(f"Could not save {path}")
    unreal.log(f"GlassHarbor test level saved | {path}")


def main():
    run = Path(os.environ["GLASS_HARBOR_MAP_RUN"])
    job = json.loads((run / "maps.json").read_text(encoding="utf-8"))
    if Path(unreal.Paths.get_project_file_path()).stem != "GlassHarbor":
        raise RuntimeError("Unexpected project")
    if job["root"] == "/Game/Phone/":
        expected = run / "Project" / "GlassHarbor.uproject"
        if (list(job["maps"]) != ["Quay"] or not expected.is_file() or
                not expected.samefile(unreal.Paths.get_project_file_path())):
            raise RuntimeError("Cookable phone course requires the isolated test project")
    elif job["root"] != "/Game/GH_TestMaps/" + run.name or not run.name.isalnum():
        raise RuntimeError("Unexpected generated map directory")
    meshes = {name: unreal.load_asset(f"/Engine/BasicShapes/{name}.{name}")
              for name in ("Cube", "Cylinder", "Sphere")}
    if not all(meshes.values()):
        raise RuntimeError("Missing Engine/BasicShapes assets")
    for name, layout in job["maps"].items():
        if not name.isalnum():
            raise ValueError("Bad map identifier")
        build_map(job["root"].rstrip("/") + "/" + name, layout, meshes)
    (run / "generated.json").write_text(json.dumps({
        "maps": list(job["maps"]), "root": job["root"],
        "engine": unreal.SystemLibrary.get_engine_version(),
    }), encoding="utf-8")


main()
