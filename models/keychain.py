# Builds every part of the 404 page's keychain in Blender and writes them to one file.
# See models/README.md for how to run it.
#
# Units: the 4s are 7.8 tall, and so is the clasp with its eye. X is right, Z is up, -Y faces the viewer.
# Each part's origin is the point it hangs from.
import gzip, json, math, os
from math import cos, pi, sin

import bmesh, bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt, interpolate_bezier, tessellate_polygon
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../public/404")
FONT = os.path.join(HERE, "geist.ttf")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# The order is the material number in the shader (src/keychain/scene.ts). Colors here are for Blender only.
MATERIALS = {
    "polished": ((0.60, 0.575, 0.55), 1, 0.17),
    "satin": ((0.60, 0.575, 0.55), 1, 0.27),
    "brushed": ((0.60, 0.575, 0.55), 1, 0.30),
    "cream": ((0.84, 0.77, 0.67), 0, 0.42),
    "kraft": ((0.50, 0.28, 0.13), 0, 0.80),
    "webbing": ((0.016, 0.016, 0.018), 0, 0.85),
    "print": ((0.88, 0.88, 0.87), 0, 0.60),
    "cord": ((0.72, 0.030, 0.015), 0, 0.55),
    "picture": ((0.10, 0.09, 0.09), 0, 0.35),
}
mats = {}
for name, (color, metal, rough) in MATERIALS.items():
    mat = mats[name] = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough


# ---------------------------------------------------------------- shapes

def add(mesh, mat, at=(0, 0, 0), turn=None):
    obj = bpy.data.objects.new(mat, mesh)
    scene.collection.objects.link(obj)
    mesh.materials.clear()
    mesh.materials.append(mats[mat])
    mesh.transform(Matrix.Translation(at) @ (turn.to_matrix().to_4x4() if turn else Matrix()))
    for face in mesh.polygons:
        face.use_smooth = True
    return obj


def make(verts, faces, mat, **where):
    mesh = bpy.data.meshes.new(mat)
    mesh.from_pydata(verts, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return add(mesh, mat, **where)


def bridge(rings, closed=False):
    faces = []
    count = len(rings)
    size = len(rings[0])
    for i in range(count if closed else count - 1):
        a, b = rings[i], rings[(i + 1) % count]
        faces += [(a[k], a[(k + 1) % size], b[(k + 1) % size], b[k]) for k in range(size)]
    return faces if closed else faces + [tuple(rings[0]), tuple(rings[-1])]


def tube(path, radius, mat, sides=16, closed=False, slant=(None, None), up=Vector((0, -1, 0)), flat=1, **where):
    """A tube along a path. `radius` is a number or one per point. `slant` cuts an end at an angle and rounds it."""
    path = [Vector(p) for p in path]
    last = len(path) - 1
    radii = radius if isinstance(radius, list) else [radius] * len(path)
    verts, rings = [], []

    def ring(point, along, r, shift=0, slope=0):
        side = along.cross(up).normalized()
        front = side.cross(along).normalized()
        start = len(verts)
        for k in range(sides):
            a = 2 * pi * k / sides
            verts.append(point + side * cos(a) * r + front * sin(a) * r * flat + along * (shift + slope * cos(a) * r))
        rings.append(list(range(start, start + sides)))

    def tangent(i):
        before = path[i - 1] if closed or i else path[0]
        after = path[(i + 1) % len(path)] if closed or i < last else path[-1]
        return (after - before).normalized()

    round_ = 0.05
    cap = [(0, 0), (0.6, 0.36), (0.9, 0.81)]
    if slant[0] is not None:
        for f, s in cap:
            ring(path[0], tangent(0), radii[0] - round_ + round_ * sin(f * pi / 2), round_ * s, slant[0])
    for i, point in enumerate(path):
        slope = shift = 0
        if slant[0] is not None:
            slope += slant[0] * max(0, 1 - i / 3)
            shift = round_ if i == 0 else shift
        if slant[1] is not None:
            slope += slant[1] * max(0, 1 - (last - i) / 3)
            shift = -round_ if i == last else shift
        ring(point, tangent(i), radii[i], shift, slope)
    if slant[1] is not None:
        for f, s in reversed(cap):
            ring(path[-1], tangent(last), radii[-1] - round_ + round_ * sin(f * pi / 2), -round_ * s, slant[1])
    return make(verts, bridge(rings, closed), mat, **where)


def lathe(profile, mat, sides=48, **where):
    """Spins (radius, z) points around the Z axis."""
    verts = [(r * cos(2 * pi * k / sides), r * sin(2 * pi * k / sides), z) for r, z in profile for k in range(sides)]
    return make(verts, bridge([list(range(i * sides, (i + 1) * sides)) for i in range(len(profile))]), mat, **where)


def collar(r, top, bottom, edge, steps=4):
    quarter = [i * pi / 2 / steps for i in range(steps + 1)]
    return [(r - edge + edge * sin(a), top - edge + edge * cos(a)) for a in quarter] + [
        (r - edge + edge * cos(a), bottom + edge - edge * sin(a)) for a in quarter
    ]


def box(size, edge, mat, steps=4, **where):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=edge, segments=steps, profile=0.5, affect="EDGES")
    mesh = bpy.data.meshes.new(mat)
    bm.to_mesh(mesh)
    bm.free()
    return add(mesh, mat, **where)


def ball(size, mat, sides=32, shape=None, **where):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=sides, v_segments=sides // 2, radius=1)
    for v in bm.verts:
        v.co = Vector(shape(v.co)) if shape else v.co
        v.co *= Vector(size)
    mesh = bpy.data.meshes.new(mat)
    bm.to_mesh(mesh)
    bm.free()
    return add(mesh, mat, **where)


def arc(r, start, end, steps, x=0, z=0, y=0):
    return [(x + r * cos(start + (end - start) * i / steps), y, z + r * sin(start + (end - start) * i / steps)) for i in range(steps + 1)]


def torus(r, wire, mat, steps=40, sides=12, z=0, y=0, side_on=False, **where):
    path = arc(r, 0, 2 * pi, steps, z=z, y=y)[:-1]
    if side_on:
        path = [(0, px, pz) for px, _, pz in path]
        return tube(path, wire, mat, sides, closed=True, up=Vector((1, 0, 0)), **where)
    return tube(path, wire, mat, sides, closed=True, **where)


def plate(path, size, viewbox, depth, bevel, mat, at, grow=0):
    """Cuts an SVG path out of a sheet with rounded edges. `at` is its middle. `grow` makes thin lines thicker."""
    file = os.path.join(bpy.app.tempdir, "shape.svg")
    with open(file, "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {viewbox} {viewbox}"><path d="{path}"/></svg>')
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=file)
    curve = (set(bpy.data.objects) - before).pop()
    corners = [p.co for spline in curve.data.splines for p in spline.bezier_points]
    unit = size / max(max(c[i] for c in corners) - min(c[i] for c in corners) for i in (0, 1))
    loops = []
    for spline in curve.data.splines:
        loop, points = [], spline.bezier_points
        for a, b in zip(points, [*points[1:], points[0]]):
            straight = (a.handle_right - a.co).length < 1e-6 or (a.handle_right - a.co).normalized().dot((b.co - a.co).normalized()) > 0.9999
            steps = 2 if straight else max(3, round((b.co - a.co).length * unit / 0.16) + 2)
            loop += interpolate_bezier(a.co, a.handle_right, b.handle_left, b.co, steps)[:-1]
        loops.append([Vector((v.x, v.y)) for v in loop])
    bpy.data.objects.remove(curve)
    flat = [v for loop in loops for v in loop]
    low = Vector((min(v.x for v in flat), min(v.y for v in flat)))
    high = Vector((max(v.x for v in flat), max(v.y for v in flat)))
    k = size / max(high - low)
    loops = [[(v - (low + high) / 2) * k for v in loop] for loop in loops]
    area = lambda loop: sum(a.x * b.y - b.x * a.y for a, b in zip(loop, [*loop[1:], loop[0]]))
    loops.sort(key=lambda loop: -abs(area(loop)))
    verts, faces, front, back, offsets = [], [], [], [], []
    for i, loop in enumerate(loops):
        loop = [v for j, v in enumerate(loop) if (v - loop[j - 1]).length > 0.012]
        if (area(loop) > 0) != (i == 0):  # the sheet is always on the left of the line
            loop.reverse()
        inward = []
        for j, v in enumerate(loop):
            a, b = (v - loop[j - 1]).normalized(), (loop[(j + 1) % len(loop)] - v).normalized()
            n = Vector((-a.y - b.y, a.x + b.x))
            n = n.normalized() if n.length > 1e-4 else Vector((-a.y, a.x))
            inward.append(n * min(2.2, 1 / max(0.2, n.dot(Vector((-a.y, a.x))))))
        rings = []
        for inset, y in [(1, -1), (0.3, -0.7), (0, 0), (0, 0), (0.3, 0.7), (1, 1)]:
            deep = {-1: -depth / 2, 1: depth / 2, -0.7: -depth / 2 + bevel * 0.3, 0.7: depth / 2 - bevel * 0.3, 0: (depth / 2 - bevel) * (1 if len(rings) > 2 else -1)}[y]
            rings.append(list(range(len(verts), len(verts) + len(loop))))
            verts += [Vector((v.x + n.x * (bevel * inset - grow), deep, v.y + n.y * (bevel * inset - grow))) for v, n in zip(loop, inward)]
        faces += bridge(rings)[:-2]
        front.append(rings[0])
        back.append(rings[-1])
    for side in (front, back):
        ids = [v for ring in side for v in ring]
        faces += [tuple(ids[v] for v in t) for t in tessellate_polygon([[Vector((verts[v].x, verts[v].z, 0)) for v in ring] for ring in side])]
    return make(verts, faces, mat, at=at)


def modify(obj, kind, **settings):
    modifier = obj.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    graph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(graph), depsgraph=graph)
    obj.modifiers.clear()
    obj.data = mesh
    return obj


def merge(objects):
    for o in bpy.data.objects:
        o.select_set(o in objects)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    return objects[0]


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


# ---------------------------------------------------------------- parts

# The clasp's arch: its radius, its wire, where the wire is cut for the gate, and the gate's pin.
ARCH, WIRE, CUT, PIN = 2.135, 0.39, -0.28, -2.08


def cut_out(points, thick, mat):
    """A flat piece with this (x, z) outline, its front towards the viewer."""
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, -thick / 2, z)) for x, z in points])
    side = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, thick, 0), verts=[v for v in side["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.02, segments=2, profile=0.5, affect="EDGES")
    mesh = bpy.data.meshes.new(mat)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def clasp():
    r, foot = ARCH, -2.475
    # The middle of the arc is the origin. The straight sides go down into the block, which lines up with the bar of the 4s.
    path = [(r, 0, foot * (1 - i / 24)) for i in range(24)] + arc(r, 0, pi, 64) + [(-r, 0, CUT * i / 4) for i in range(1, 5)]
    parts = [tube(path, WIRE, "polished", 32, slant=(None, 0))]
    parts.append(box((5.1, 1.36, 1.28), 0.18, "brushed", 4, at=(0, 0, -3.1)))
    parts += [lathe(collar(WIRE + 0.05, -2.36, -2.5, 0.03, 2), "satin", 32, at=(x, 0, 0)) for x in (-r, r)]
    parts.append(lathe(collar(0.74, -3.7, -3.98, 0.08), "satin"))
    parts.append(lathe([(0.56, -3.9), (0.56, -4.1)], "satin", 32))
    # The nose ends in a flat hook, which goes into the gate and holds its small pin.
    hook = [(-0.25, 0.1), (0.25, 0.1), (0.25, -0.12)] + [(0.05 + 0.11 * cos(a), -0.23 + 0.11 * sin(a)) for a in (pi / 2 + pi * i / 8 for i in range(9))] + [(0.25, -0.34), (0.25, -0.42), (0.17, -0.5), (-0.17, -0.5), (-0.25, -0.42)]
    parts.append(add(cut_out(hook, 0.15, "satin"), "satin", at=(-r, 0, CUT)))
    # The gate turns on a flat blade.
    parts.append(tube([(-r, 0, PIN - 0.05), (-r, 0, foot)], WIRE, "satin", 32, flat=0.6))
    return parts


def gate():
    # The clasp's left side. It is slit at the top for the nose, round at the pin, and grooved where a thumb pushes.
    top, groove = CUT - 0.045, 0.03
    profile = [(0, top), (0.2, top)] + [(WIRE - 0.05 + 0.05 * sin(a), top - 0.05 + 0.05 * cos(a)) for a in (pi / 8 * i for i in range(5))]
    for k in range(4):
        z = -1.08 - 0.13 * k
        profile += [(WIRE - groove * sin(pi * i / 6), z - 0.075 * i / 6) for i in range(7)]
    profile += [(WIRE * cos(a), PIN - WIRE * sin(a)) for a in (pi / 2 * i / 12 for i in range(13))]
    profile[-1] = (0, PIN - WIRE)
    body = lathe(profile, "polished", 48, at=(-ARCH, 0, 0))
    modify(body, "WELD", merge_threshold=1e-4)
    slit = add(cut_out([(-0.6, top + 0.2), (0.6, top + 0.2), (0.6, top - 0.6), (-0.6, top - 0.6)], 0.2, "satin"), "satin", at=(-ARCH, 0, 0))
    modify(body, "BOOLEAN", object=slit, operation="DIFFERENCE", solver="EXACT")
    bpy.data.objects.remove(slit)
    rivets = [ball((r, 0.4 * r, r), "satin", 24, at=(-ARCH, y * (WIRE - 0.01), z)) for r, z in ((0.15, PIN), (0.075, CUT - 0.23)) for y in (-1, 1)]
    catch = lathe([(0.07, WIRE - 0.05), (0.07, 0.05 - WIRE)], "satin", 12, at=(-ARCH, 0, CUT - 0.23), turn=Euler((pi / 2, 0, 0)))
    return [body, catch, *rivets]


def eye():
    # Turns under the clasp and carries the ring. The origin is the middle of its hole, which is wide enough
    # for the ring to slide round in it.
    return [
        lathe(collar(0.66, 0.72, 0.41, 0.09), "satin", 40),
        torus(0.52, 0.15, "satin", 44, 16, side_on=True),
    ]


def ring():
    # Goes through the eye. The origin is its middle.
    return [torus(1.73, 0.19, "polished", 96, 28)]


# A link hangs on the one above it, so from one to the next is its height less both wires. Every opening is wider
# than the wire in it, or a chain could not bend without cutting through itself.
def link(w=0.96, h=1.44, d=0.26):
    r, s = (w - d) / 2, (h - d) / 2 - (w - d) / 2
    path = arc(r, 0, pi, 12, z=s) + arc(r, pi, 2 * pi, 12, z=-s)
    return [tube(path, d / 2, "polished", 12, closed=True)]


def hoop():
    # The first link of a chain. It is wide enough for the ring to go through.
    return link(1.10, 1.40, 0.24)


def fine():
    # The X is light, so its chain is half as heavy as the others.
    return link(0.56, 0.86, 0.16)


def finehoop():
    return link(0.86, 0.86, 0.16)


def bead():
    return [
        ball((0.19, 0.19, 0.19), "polished", 14),
        lathe([(0.055, 0.30), (0.055, -0.30)], "satin", 6),
    ]


def cord():
    # One turn of three twisted strands, so copies in a row line up.
    parts = []
    length, strand, offset = 0.42, 0.088, 0.066
    for k in range(3):
        path = [(offset * cos(a), offset * sin(a), z) for i in range(-1, 9) for a, z in [(2 * pi * (i / 24 + k / 3), length / 2 - length * i / 8)]]
        parts.append(tube(path, strand, "cord", 7))
    return parts


def crimp():
    return [lathe([(0.24, 0.47), (0.30, 0.52)] + collar(0.34, 0.5, -0.5, 0.05, 2) + [(0.30, -0.52), (0.24, -0.47)], "satin", 28)]


GITHUB = "M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
X = "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"


def github():
    # The mark is a disc with the cat cut out of it, so it is the charm. The cord goes through the eyelet.
    return [plate(GITHUB, 5.5, 16, 0.5, 0.06, "brushed", (0, 0, -3.02)), torus(0.30, 0.11, "satin", 24, 10, z=-0.12)]


def x():
    # The eyelet sits on the thick stroke, at the top left.
    return [plate(X, 3.9, 24, 0.62, 0.08, "satin", (1.18, 0, -2.36), grow=0.075), torus(0.26, 0.1, "satin", 28, 10, z=-0.16)]


def cup():
    top = -0.55
    body = [(1.0, top - 4.45), (1.07, top - 4.40), (1.10, top - 4.30), (1.46, top - 0.62), (1.46, top - 0.5)]
    sleeve = [(1.17, top - 3.42), (1.225, top - 3.42), (1.25, top - 3.38), (1.44, top - 1.42), (1.42, top - 1.36), (1.36, top - 1.36)]
    lid = [
        (1.44, top - 0.78), (1.60, top - 0.76), (1.65, top - 0.68), (1.65, top - 0.50), (1.60, top - 0.42), (1.50, top - 0.38),
        (1.47, top - 0.30), (1.41, top - 0.02), (1.35, top + 0.04), (1.24, top + 0.04), (1.18, top - 0.02), (1.15, top - 0.10), (0.36, top - 0.12),
    ]
    eyelet = torus(0.40, 0.11, "cream", 32, 12, z=-0.10)  # the beads run through it
    post = lathe([(0.34, top - 0.14), (0.30, top + 0.02), (0.17, top + 0.10), (0.15, top + 0.2)], "cream", 20)
    return [lathe(body, "cream"), lathe(sleeve, "kraft"), lathe(lid, "cream"), post, eyelet]


def strap():
    parts = [torus(0.34, 0.13, "satin", 28, 10, z=-0.186), box((2.75, 0.95, 1.25), 0.14, "brushed", 3, at=(0, 0, -1.0))]
    # A band folded into a loop: down the front, round the bottom, and up the back.
    half, thick, length, open_ = 1.18, 0.075, 8.6, 0.62

    def middle(t):  # 0 at the clip in front, 1 at the clip behind
        if t < 0.46:
            f = t / 0.46
            return Vector((0, -0.14 - open_ * sin(f * pi / 2) ** 2, -1.3 - (length - open_) * f))
        if t > 0.54:
            f = (1 - t) / 0.46
            return Vector((0, 0.14 + open_ * sin(f * pi / 2) ** 2, -1.3 - (length - open_) * f))
        a = (t - 0.46) / 0.08 * pi
        return Vector((0, -(0.14 + open_) * cos(a), -1.3 - (length - open_) - (0.14 + open_) * sin(a)))

    stops = [0.46 * i / 16 for i in range(16)] + [0.46 + 0.08 * i / 12 for i in range(13)] + [0.54 + 0.46 * i / 16 for i in range(1, 17)]
    verts, rings = [], []
    for i, t in enumerate(stops):
        p = middle(t)
        along = (middle(min(1, t + 0.004)) - middle(max(0, t - 0.004))).normalized()
        out = along.cross(Vector((1, 0, 0))).normalized()
        shape = [(-half, -0.6), (-half + 0.05, -1), (half - 0.05, -1), (half, -0.6), (half, 0.6), (half - 0.05, 1), (-half + 0.05, 1), (-half, 0.6)]
        rings.append(list(range(len(verts), len(verts) + 8)))
        verts += [p + Vector((1, 0, 0)) * a + out * b * thick for a, b in shape]
    band = make(verts, bridge(rings), "webbing")
    modify(band, "EDGE_SPLIT", split_angle=math.radians(50))
    parts.append(band)
    # The word reads down the front.
    text = bpy.data.curves.new("text", "FONT")
    text.body = "THINKING"
    text.font = bpy.data.fonts.load(FONT)
    text.size = 1.36
    text.align_x, text.align_y = "CENTER", "CENTER"
    text.space_character = 1.03
    text.resolution_u = 4
    obj = bpy.data.objects.new("text", text)
    scene.collection.objects.link(obj)
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj)
    xs, ys = [v.co.x for v in mesh.vertices], [v.co.y for v in mesh.vertices]
    cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    size = 6.5 / (max(xs) - min(xs))
    print("word height", (max(ys) - min(ys)) * size)
    for v in mesh.vertices:
        z = -1.3 - 4.1 - (v.co.x - cx) * size
        t = (-1.3 - z) / (length - open_) * 0.46
        p = middle(t)
        v.co = Vector(((v.co.y - cy) * size, p.y - thick - 0.018, z))
    word = add(mesh, "print")
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    bm.to_mesh(mesh)
    bm.free()
    parts.append(word)
    return parts


FACE_SIZE, FACE_Z = 8.3, -3.7  # the picture's size and middle; the same numbers are in src/keychain/scene.ts


def pixels(name):
    image = bpy.data.images.load(os.path.join(HERE, name))
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    return np.array(image.pixels, np.float32).reshape(h, w, 4)  # from the bottom row up


def blur(a, r):
    for axis in (0, 1):
        for _ in range(2):  # twice is nearly a bell curve
            sums = np.cumsum(np.pad(a, [(r + 1, r) if k == axis else (0, 0) for k in range(a.ndim)], "edge"), axis, np.float64)
            a = (np.take(sums, range(2 * r + 1, sums.shape[axis]), axis) - np.take(sums, range(sums.shape[axis] - 2 * r - 1), axis)) / (2 * r + 1)
    return a


def outline(mask, cell=6):
    """Walks along the edge of a picture's shape. Returns its longest line, in pixels."""
    m = mask[::cell, ::cell]
    cross = lambda a, b, p, q: tuple(np.round((np.array(p) + (np.array(q) - p) * (0.5 - a) / (b - a)) * cell, 3))
    after = {}
    for y in range(m.shape[0] - 1):
        for x in range(m.shape[1] - 1):
            corners = [(x, y), (x + 1, y), (x + 1, y + 1), (x, y + 1)]
            values = [m[q][p] for p, q in corners]
            into, out = [], []
            for k in range(4):
                a, b = values[k], values[(k + 1) % 4]
                if (a > 0.5) != (b > 0.5):
                    first, second = corners[k], corners[(k + 1) % 4]
                    point = cross(a, b, first, second) if first < second else cross(b, a, second, first)
                    (out if a > 0.5 else into).append(point)
            for a, b in zip(into, out):
                after[a] = b
    loops = []
    while after:
        start = point = next(iter(after))
        loop = []
        while point in after:
            loop.append(point)
            point = after.pop(point)
        loops.append(loop)
    return max(loops, key=len)


def face():
    """A thick soft-rubber sticker: the picture on a front that rises where the picture looks raised."""
    picture = pixels("face.png")
    size = picture.shape[0]
    inside = picture[:, :, 3]
    height = pixels("face-depth.png")[:, :, 0]
    # Carry the heights past the edge before smoothing, so the edge isn't pulled down.
    full = lambda a, r: blur(a * inside, r) / np.maximum(blur(inside, r), 1e-4)
    height = blur(np.where(inside > 0.9, height, full(height, 24)), 15)
    unit = FACE_SIZE / size
    place = lambda x, y: ((x + 0.5 - size / 2) * unit, (y + 0.5 - size / 2) * unit + FACE_Z)
    raised = lambda x, y: 0.85 * (float(height[min(size - 1, max(0, round(y))), min(size - 1, max(0, round(x)))]) - 0.5)

    line = [Vector(p) for p in outline(blur(inside, 3))]
    rim, gap = [], 0.13 / unit
    for p in line:
        if not rim or (p - rim[-1]).length > gap:
            rim.append(p)
    count = len(rim)
    normals = []
    for i, p in enumerate(rim):
        along = (rim[(i + 1) % count] - rim[i - 1]).normalized()
        normals.append(Vector((along.y, -along.x)))
    if sum(p.dot(n) for p, n in zip(rim, normals)) - sum(Vector((size / 2, size / 2)).dot(n) for n in normals) < 0:
        normals = [-n for n in normals]

    # The front: the rim and a honeycomb of points inside it.
    solid = blur(inside, 9) > 0.93
    points = list(rim)
    step = 0.15 / unit
    for row in range(int(size / step / 0.866)):
        for column in range(int(size / step)):
            x, y = (column + 0.5 * (row % 2)) * step, row * step * 0.866
            if x < size and y < size and solid[int(y), int(x)]:
                points.append(Vector((x, y)))
    spots, _, faces, *_ = delaunay_2d_cdt(points, [], [list(range(count))], 1, 1e-4)
    assert len(spots) == len(points)
    verts = []
    for i, p in enumerate(spots):
        x, z = place(*p)
        soft = min(1, (float(blurred(inside, 22)[int(p.y), int(p.x)]) - 0.5) * 2.4) if i >= count else 0
        verts.append(Vector((x, -(0.10 + 0.42 * math.sqrt(max(0, soft)) + raised(*p)), z)))
    # Then round the edge, down the side and across the back.
    rings = [list(range(count))]
    for out, y in [(0.05, 0.10), (0.07, 0.24), (0.05, 0.62), (0.0, 0.74), (-0.08, 0.80)]:
        rings.append(list(range(len(verts), len(verts) + count)))
        for i, (p, n) in enumerate(zip(rim, normals)):
            x, z = place(*(p + n * out / unit))
            front = verts[i].y
            verts.append(Vector((x, front + y if y < 0.3 else y - 0.1, z)))
    faces = [tuple(f) for f in faces] + bridge(rings)[:-2]
    last = rings[-1]
    faces += [tuple(last[v] for v in t) for t in tessellate_polygon([[Vector((verts[v].x, verts[v].z, 0)) for v in last]])]

    save_picture(picture[:, :, :3], inside)
    return [make(verts, faces, "picture"), torus(0.36, 0.14, "satin", 28, 10, z=-0.197), lathe([(0.17, -0.42), (0.17, -1.0)], "satin", 16)]


cache = {}


def blurred(a, r):
    if r not in cache:
        cache[r] = blur(a, r)
    return cache[r]


def save_picture(color, inside, size=640):
    """Spreads the colors past the edge, so the sides are colored like the edge, and saves it for the web."""
    result, known = color * (inside > 0.98)[:, :, None], (inside > 0.98).astype(np.float32)
    for r in (2, 6, 18, 60, 200):
        weight = blur(known, r)
        spread = blur(result, r) / np.maximum(weight, 1e-5)[:, :, None]
        empty = (known < 0.5) & (weight > 1e-3)
        result, known = np.where(empty[:, :, None], spread, result), np.maximum(known, empty)
    image = bpy.data.images.new("face", color.shape[1], color.shape[0])
    image.pixels = np.dstack([result, np.ones_like(inside)]).astype(np.float32).ravel()
    image.scale(size, size)
    image.filepath_raw, image.file_format = os.path.join(OUT, "face.webp"), "WEBP"
    image.save(quality=86)


# ---------------------------------------------------------------- export

def shade(mesh, normals, tree, rays=72, reach=3.2):
    """How much of its surroundings each vertex sees, 0 to 1. Gives the parts their soft contact shadows."""
    directions = []
    for i in range(rays):
        z = (i + 0.5) / rays
        a = i * 2.399963
        directions.append((cos(a) * math.sqrt(1 - z), sin(a) * math.sqrt(1 - z), math.sqrt(z)))
    seen = []
    for v, n in zip(mesh.vertices, normals):
        side = n.orthogonal().normalized()
        other = n.cross(side)
        start = v.co + n * 0.02
        light = 0
        for a, b, c in directions:
            hit = tree.ray_cast(start, side * a + other * b + n * c, reach)
            light += 1 if hit[0] is None else min(1, hit[3] / reach) ** 0.7
        seen.append(light / rays)
    return seen


STEP = 0.0005  # places are rounded to this; the same number is in src/keychain/parts.ts
ways, points_used, offs = [], [], []


def strips(faces):
    """Walks from triangle to triangle, zigzagging where it can. Gives each one as (way in, a, b, c): in over the last
    one's edge a-c (0) or c-b (1), so that only c is new, or a fresh start (2)."""
    owner = {(f[i], f[(i + 1) % 3]): f for f in faces for i in range(3)}
    left, wait = dict.fromkeys(faces), []
    while left:
        way, face = 2, None
        while wait and face not in left:
            a, b = wait.pop()
            face = owner.get((a, b))
        if face not in left:
            face = next(iter(left))
            a, b = face[:2]
        while face:
            del left[face]
            c = next(v for v in face if v not in (a, b))
            yield way, a, b, c
            sides = [(0, a, c), (1, c, b)]
            sides = [side for side in (sides if way == 1 else sides[::-1]) if owner.get(side[1:]) in left]
            wait += [side[1:] for side in sides[1:]]
            face = None
            if sides:
                way, a, b = sides[0]
                face = owner[a, b]


def pack(faces, values):
    """Stores a part so that it compresses well: how to walk over its triangles, and how far each new point is from
    where the ones around it suggest. src/keychain/parts.ts does the same walk to read it."""
    number, last, known = {}, (0, 0, 0), 0

    def point(v, guess):
        nonlocal known
        if v in number:  # used before: how far its number is from the last such one, skipping 0
            step = number[v] - known
            points_used.append(step + 1 if step >= 0 else step)
            known = number[v]
        else:
            number[v] = len(number)
            points_used.append(0)
            offs.append(values[v] - guess)

    count = 0
    for way, a, b, c in strips(faces):
        ways.append(way)
        if way == 2:
            point(a, values[last[2]] if number else 0)
            point(b, values[a])
            point(c, values[b])
        else:
            far = last[0] if way else last[1]
            point(c, values[a] + values[b] - values[far])
        last = (a, b, c)
        count += 1
    return len(number), count


PARTS = {"clasp": clasp, "gate": gate, "eye": eye, "ring": ring, "hoop": hoop, "link": link, "fine": fine, "finehoop": finehoop, "bead": bead, "cord": cord, "crimp": crimp, "github": github, "x": x, "cup": cup, "strap": strap, "face": face}
names = list(MATERIALS)
header, column = [], 0
for part, build in PARTS.items():
    obj = merge(build())
    obj.name = part
    modify(obj, "TRIANGULATE", quad_method="FIXED")  # every square cut the same way, which packs far better
    modify(obj, "EDGE_SPLIT", split_angle=math.radians(58))
    mesh = obj.data
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
    # Weighted by area, so a bevel shades like a rounded edge and the flat face beside it stays flat.
    normals = [Vector() for _ in mesh.vertices]
    for p in mesh.polygons:
        for v in p.vertices:
            normals[v] += p.normal * p.area
    normals = [n.normalized() if n.length > 1e-9 else Vector((0, 0, 1)) for n in normals]
    light = shade(mesh, normals, tree)
    slot = {}
    for p in mesh.polygons:
        for v in p.vertices:
            slot[v] = names.index(mesh.materials[p.material_index].name)
    light = [1 if names[slot[i]] == "picture" else a for i, a in enumerate(light)]  # it has its own shadows
    layer = mesh.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    for i, a in enumerate(light):
        layer.data[i].color = (a, a, a, 1)
    points = np.array([v.co for v in mesh.vertices])[:, [0, 2, 1]] * (1, 1, -1)  # to the browser's axes: Y up, Z towards the viewer
    values = np.round(np.column_stack([points / STEP, np.array(light) * 63, [slot[v] for v in range(len(light))]])).astype(int)
    vertices, triangles = pack([tuple(p.vertices) for p in mesh.polygons], values)
    header.append({"name": part, "vertices": vertices, "triangles": triangles})
    print("PART", part, vertices, triangles, [round(float(v), 2) for v in points.min(0)], [round(float(v), 2) for v in points.max(0)])
    obj.location.x = column
    column += 11 if part in ("github", "x", "cup", "strap", "clasp") else 5

head = json.dumps(header, separators=(",", ":")).encode()

# Every number is two bytes, small ones first whatever their sign. Low bytes, then high bytes: they compress better apart.
numbers = np.array(ways + points_used + list(np.array(offs).T.ravel()))
numbers = np.where(numbers < 0, -2 * numbers - 1, 2 * numbers).astype("<u2")
body = np.frombuffer(numbers.tobytes(), np.uint8).reshape(-1, 2).T.tobytes()
with open(os.path.join(OUT, "keychain.bin"), "wb") as f:
    f.write(gzip.compress(len(head).to_bytes(4, "little") + head + body, 9, mtime=0))
print("SIZE", os.path.getsize(os.path.join(OUT, "keychain.bin")), "TRIANGLES", sum(h["triangles"] for h in header))
if "BLEND_DIR" in os.environ:  # to look at the parts in Blender
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.environ["BLEND_DIR"], "keychain.blend"))
