import bpy
import numpy as np

import pack

MM = 0.001


class Paint:
    def __init__(self, name):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.nodes, self.links = self.material.node_tree.nodes, self.material.node_tree.links
        self.nodes.clear()
        self.out = self.nodes.new('ShaderNodeOutputMaterial')
        self.spot = self.nodes.new('ShaderNodeTexCoord').outputs['Object']
        self.facing = self.nodes.new('ShaderNodeNewGeometry').outputs['True Normal']

    def join(self, value, socket):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        elif isinstance(value, tuple) and len(value) == 3 and len(socket.default_value) == 4:
            socket.default_value = (*value, 1)
        else:
            socket.default_value = value

    def math(self, kind, a, b=0.0, clamp=False):
        node = self.nodes.new('ShaderNodeMath')
        node.operation, node.use_clamp = kind, clamp
        self.join(a, node.inputs[0])
        self.join(b, node.inputs[1])
        return node.outputs[0]

    def add(self, a, b):
        return self.math('ADD', a, b)

    def times(self, a, b):
        return self.math('MULTIPLY', a, b)

    def between(self, value, low, high, first=0.0, last=1.0):
        node = self.nodes.new('ShaderNodeMapRange')
        node.interpolation_type = 'SMOOTHSTEP'
        for socket, held in zip(node.inputs, (value, low, high, first, last)):
            self.join(held, socket)
        return node.outputs[0]

    def mix(self, share, a, b):
        node = self.nodes.new('ShaderNodeMix')
        node.data_type = 'RGBA'
        self.join(share, node.inputs[0])
        self.join(a, node.inputs[6])
        self.join(b, node.inputs[7])
        return node.outputs[2]

    def split(self, vector):
        node = self.nodes.new('ShaderNodeSeparateXYZ')
        self.join(vector, node.inputs[0])
        return node.outputs

    def scaled(self, x, y, z, turn=(0, 0, 0)):
        node = self.nodes.new('ShaderNodeMapping')
        self.join(self.spot, node.inputs[0])
        node.inputs['Rotation'].default_value = turn
        node.inputs['Scale'].default_value = (x, y, z)
        return node.outputs[0]

    def noise(self, where, scale=1.0, detail=4.0, rough=0.55):
        node = self.nodes.new('ShaderNodeTexNoise')
        self.join(where, node.inputs['Vector'])
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        node.inputs['Roughness'].default_value = rough
        return node.outputs[0]

    def shut(self, far, inside=False):
        node = self.nodes.new('ShaderNodeAmbientOcclusion')
        node.inside, node.samples = inside, 8
        node.only_local = inside
        node.inputs['Distance'].default_value = far * MM
        return node.outputs['AO']

    def edges(self, far=1.5):
        return self.math('SUBTRACT', 1.0, self.shut(far, True))

    def ridges(self, wide):
        soft = self.nodes.new('ShaderNodeBevel')
        soft.samples = 8
        soft.inputs['Radius'].default_value = wide * MM
        turned = self.nodes.new('ShaderNodeVectorMath')
        turned.operation = 'DOT_PRODUCT'
        self.links.new(soft.outputs[0], turned.inputs[0])
        self.links.new(self.nodes.new('ShaderNodeNewGeometry').outputs['Normal'], turned.inputs[1])
        open_ = self.between(self.shut(wide * 2), 0.5, 0.72)
        return self.times(self.math('SUBTRACT', 1.0, turned.outputs['Value']), open_)

    def picture(self, image, low, high, side):
        x, y, z = self.split(self.spot)
        join = self.nodes.new('ShaderNodeCombineXYZ')
        round_ = isinstance(side, tuple)
        if round_:
            up = self.math('SUBTRACT', z, side[0] * MM)
            turn = self.math('ARCTAN2', up, y)
            across, over = x, self.times(turn, side[1] * MM)
        else:
            across, over = (x, z) if side else (self.times(y, -1.0), x)
        self.join(self.math('DIVIDE', self.math('SUBTRACT', across, low[0] * MM), (high[0] - low[0]) * MM), join.inputs[0])
        self.join(self.math('DIVIDE', self.math('SUBTRACT', over, low[1] * MM), (high[1] - low[1]) * MM), join.inputs[1])
        node = self.nodes.new('ShaderNodeTexImage')
        node.image, node.extension = image, 'CLIP'
        self.join(join.outputs[0], node.inputs[0])
        if round_:
            facing = self.split(self.facing)
            out = self.add(self.times(facing[1], self.math('COSINE', turn)), self.times(facing[2], self.math('SINE', turn)))
            far = self.math('SQRT', self.add(self.times(y, y), self.times(up, up)))
            turned = self.times(self.math('GREATER_THAN', out, 0.8), self.math('LESS_THAN', far, (side[1] + 1.2) * MM))
        else:
            turned = self.math('GREATER_THAN', self.times(self.split(self.facing)[1], side) if side else self.split(self.facing)[2], 0.7)
        return self.times(self.split(node.outputs[0])[0], turned)

    def finish(self, color, rough, metal, height, deep=0.05, soft=0.5):
        node = self.nodes.new('ShaderNodeBevel')
        node.samples = 6
        node.inputs['Radius'].default_value = soft * MM
        bump = self.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value = deep * MM
        bump.inputs['Strength'].default_value = 1
        self.join(height, bump.inputs['Height'])
        self.join(node.outputs[0], bump.inputs['Normal'])
        shader = self.nodes.new('ShaderNodeBsdfPrincipled')
        self.join(bump.outputs[0], shader.inputs['Normal'])
        surface = self.nodes.new('ShaderNodeCombineColor')
        for value, socket in zip((self.shut(26), rough, metal), surface.inputs):
            self.join(value, socket)
        glow = self.nodes.new('ShaderNodeEmission')
        self.ways = {'color': color, 'surface': surface.outputs[0]}
        self.glow, self.shader = glow, shader
        return self

    def show(self, what):
        if what == 'normal':
            self.links.new(self.shader.outputs[0], self.out.inputs[0])
            return
        self.join(self.ways[what], self.glow.inputs[0])
        self.links.new(self.glow.outputs[0], self.out.inputs[0])


def scuffed(paint, patchy, ridge, wear):
    rim = paint.times(paint.ridges(0.9), paint.between(patchy, 0.3, 0.62, 0.35, 1.5))
    crest = paint.times(paint.ridges(ridge), paint.between(patchy, 0.4, 0.62, 0.0, 1.4))
    return paint.math('MULTIPLY', paint.math('MAXIMUM', paint.between(rim, 0.012, 0.085, 0.0, 1.0), paint.between(crest, 0.014, 0.1, 0.0, 0.62)), wear, True)


def handled(paint, color, gloss, crevice, tone, dust):
    if not dust:
        return color, gloss
    cloud = paint.between(paint.noise(paint.scaled(1, 1, 1), 48, 5, 0.6), 0.42, 0.7)
    x, y, up = paint.split(paint.facing)
    lying = paint.between(up, 0.2, 0.95, 0.25, 1.0)
    hem = paint.times(paint.between(crevice, 0.05, 0.6), paint.between(crevice, 0.7, 1.0, 1.0, 0.2))
    film = paint.math('ADD', paint.times(paint.times(cloud, lying), 0.15 * dust), paint.times(hem, 0.26 * dust), True)
    long = paint.between(paint.noise(paint.scaled(22, 620, 620, (0.0, 0.24, 0.12)), 1, 2, 0.4), 0.68, 0.73)
    cross = paint.between(paint.noise(paint.scaled(420, 60, 420, (0.3, 0.0, 0.5)), 1, 2, 0.4), 0.7, 0.75)
    scars = paint.times(paint.math('MAXIMUM', long, cross), paint.between(paint.noise(paint.scaled(1, 1, 1), 34, 3), 0.44, 0.6))
    color = paint.mix(film, color, (0.1, 0.086, 0.066))
    color = paint.mix(paint.times(scars, 0.5 * dust), color, tuple(value * 3.2 + 0.03 for value in tone))
    return color, paint.add(gloss, paint.add(paint.times(film, 0.3), paint.times(scars, 0.12)))


def steel(name, tone, bare=(0.46, 0.45, 0.43), rough=0.4, wear=1.0, warm=(0.115, 0.093, 0.073), marks=(), brush=0.4, soft=0.5, ridge=3.4, grime=0.75):
    paint = Paint(name)
    broad = paint.noise(paint.scaled(1, 1, 1), 28, 5)
    grit = paint.noise(paint.scaled(1, 1, 1), 1500, 3, 0.6)
    patchy = paint.noise(paint.scaled(1, 1, 1), 160, 5, 0.65)
    scored = paint.noise(paint.scaled(34, 1500, 1500, (0.0, 0.16, 0.05)), 1, 2, 0.4)
    slashed = paint.noise(paint.scaled(60, 1300, 1300, (0.0, -0.62, 0.1)), 1, 2, 0.4)
    scratch = paint.times(paint.add(paint.between(scored, 0.66, 0.74), paint.times(paint.between(slashed, 0.7, 0.77), 0.7)), paint.between(broad, 0.46, 0.64))
    worn = scuffed(paint, patchy, ridge, wear)
    rubbed = paint.times(paint.between(broad, 0.55, 0.78), 0.14 * wear)
    crevice = paint.between(paint.shut(5), 0.3, 0.85, 1.0, 0.0)
    color = paint.mix(paint.between(patchy, 0.35, 0.75, 0.0, 0.24), tone, warm)
    color = paint.mix(paint.math('ADD', paint.times(scratch, 0.5 * wear), rubbed, True), color, tuple(value * 0.5 for value in bare))
    color = paint.mix(worn, color, bare)
    color = paint.mix(paint.times(crevice, grime), color, (0.022, 0.017, 0.012))
    gloss = paint.add(paint.between(patchy, 0.25, 0.75, rough - 0.04, rough + 0.08), paint.times(grit, 0.06))
    gloss = paint.add(gloss, paint.add(paint.times(crevice, 0.28), paint.times(worn, -0.1)))
    height = paint.add(paint.times(grit, 0.32), paint.add(paint.times(scratch, -0.5), paint.times(paint.noise(paint.scaled(40, 1600, 1600), 1, 2), brush)))
    for image, low, high, side in marks:
        etched = paint.picture(image, low, high, side)
        height = paint.add(height, paint.times(etched, -5.0))
        color = paint.mix(paint.times(etched, 0.75), color, (0.012, 0.011, 0.01))
        gloss = paint.add(gloss, paint.times(etched, 0.25))
    return paint.finish(color, gloss, paint.math('SUBTRACT', 1.0, paint.times(crevice, 0.35)), height, 0.05, soft)


def laminate(name, light=(0.235, 0.078, 0.025), dark=(0.088, 0.024, 0.0095), ply=1.55):
    paint = Paint(name)
    wave = paint.noise(paint.scaled(7, 26, 18), 1, 4)
    x, y, z = paint.split(paint.spot)
    depth = paint.math('DIVIDE', paint.add(y, paint.times(paint.math('SUBTRACT', wave, 0.5), 3.4 * MM)), ply * MM)
    layer, part = paint.math('FLOOR', depth), paint.math('FRACT', depth)
    white = paint.nodes.new('ShaderNodeTexWhiteNoise')
    white.noise_dimensions = '1D'
    paint.join(layer, white.inputs['W'])
    along = paint.noise(paint.scaled(16, 420, 420), 1, 5, 0.6)
    streaks = paint.noise(paint.scaled(26, 1500, 1500), 1, 3, 0.6)
    pores = paint.between(paint.noise(paint.scaled(90, 2200, 2200), 1, 2, 0.5), 0.63, 0.72)
    odd = paint.math('MODULO', paint.math('ABSOLUTE', layer), 2.0)
    tone = paint.add(paint.add(paint.times(white.outputs[0], 0.3), paint.times(odd, 0.2)), paint.between(along, 0.3, 0.7, 0.0, 0.62))
    glue = paint.math('ADD', paint.between(part, 0.0, 0.09, 1.0, 0.0), paint.between(part, 0.93, 1.0), True)
    color = paint.mix(tone, light, dark)
    color = paint.mix(paint.between(streaks, 0.4, 0.66, 0.0, 0.55), color, tuple(value * 0.45 for value in dark))
    color = paint.mix(paint.times(glue, 0.28), color, tuple(value * 0.35 for value in dark))
    color = paint.mix(paint.times(pores, 0.6), color, tuple(value * 0.25 for value in dark))
    patchy = paint.noise(paint.scaled(1, 1, 1), 130, 5, 0.65)
    broad = paint.noise(paint.scaled(1, 1, 1), 24, 4)
    worn = paint.between(paint.times(paint.edges(2.6), paint.between(patchy, 0.35, 0.65, 0.2, 1.5)), 0.34, 0.75)
    nicks = paint.times(paint.between(paint.noise(paint.scaled(120, 420, 420, (0, 0.3, 0)), 1, 3, 0.5), 0.69, 0.74), paint.between(broad, 0.45, 0.6))
    color = paint.mix(paint.times(paint.math('ADD', worn, nicks, True), 0.62), color, (0.40, 0.19, 0.075))
    crevice = paint.between(paint.shut(7), 0.3, 0.9, 1.0, 0.0)
    color = paint.mix(paint.times(crevice, 0.7), color, (0.018, 0.009, 0.005))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, 0.36, 0.5), paint.add(paint.times(streaks, 0.1), paint.math('ADD', paint.times(worn, 0.22), paint.add(paint.times(nicks, 0.25), paint.times(crevice, 0.25)))))
    height = paint.add(paint.times(streaks, 0.8), paint.add(paint.times(glue, -0.7), paint.add(paint.times(pores, -1.2), paint.times(nicks, -3.0))))
    return paint.finish(color, gloss, 0.0, height, 0.05, 0.9)


def enamel(name, tone=(0.021, 0.022, 0.024), rough=0.4, wear=1.0, under=(0.36, 0.35, 0.34), marks=(), ridge=2.2, soft=0.5, dust=0):
    paint = Paint(name)
    patchy = paint.noise(paint.scaled(1, 1, 1), 170, 5, 0.65)
    broad = paint.noise(paint.scaled(1, 1, 1), 26, 4)
    grit = paint.noise(paint.scaled(1, 1, 1), 1100, 3, 0.6)
    scored = paint.noise(paint.scaled(38, 1400, 1400, (0.0, 0.2, 0.05)), 1, 2, 0.4)
    slashed = paint.noise(paint.scaled(60, 1300, 1300, (0.0, -0.7, 0.1)), 1, 2, 0.4)
    scratch = paint.times(paint.add(paint.between(scored, 0.67, 0.74), paint.between(slashed, 0.71, 0.77)), paint.between(broad, 0.46, 0.62))
    worn = paint.times(scuffed(paint, patchy, ridge, wear), paint.between(paint.noise(paint.scaled(1, 1, 1), 15, 3), 0.4, 0.58, 0.3, 1.0))
    crevice = paint.between(paint.shut(5), 0.3, 0.85, 1.0, 0.0)
    color = paint.mix(paint.between(broad, 0.3, 0.75), tone, tuple(value * 1.45 for value in tone))
    color = paint.mix(paint.times(scratch, 0.35 * wear), color, tuple(value * 4 for value in tone))
    color = paint.mix(worn, color, under)
    color = paint.mix(paint.times(crevice, 0.7), color, (0.012, 0.01, 0.008))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, rough - 0.05, rough + 0.07), paint.add(paint.times(grit, 0.07), paint.add(paint.times(crevice, 0.25), paint.times(worn, -0.08))))
    color, gloss = handled(paint, color, gloss, crevice, tone, dust)
    height = paint.add(paint.times(grit, 0.55), paint.add(paint.times(scratch, -0.4), paint.times(worn, -0.5)))
    for image, low, high, side, *ink in marks:
        etched_ = paint.picture(image, low, high, side)
        height = paint.add(height, paint.times(etched_, -4.0))
        color = paint.mix(paint.times(etched_, 0.85), color, ink[0] if ink else (0.006, 0.006, 0.006))
        gloss = paint.add(gloss, paint.times(etched_, 0.2))
    return paint.finish(color, gloss, paint.between(worn, 0.0, 1.0, 0.16, 1.0), height, 0.05, soft)


def polymer(name, tone=(0.02, 0.02, 0.0215), rough=0.52, grain=1.0, wear=1.0, marks=(), soft=0.8, dust=0):
    paint = Paint(name)
    broad = paint.noise(paint.scaled(1, 1, 1), 30, 4)
    patchy = paint.noise(paint.scaled(1, 1, 1), 190, 5, 0.65)
    pebble = paint.between(paint.noise(paint.scaled(1, 1, 1), 1250, 2, 0.5), 0.4, 0.62)
    nicks = paint.times(paint.between(paint.noise(paint.scaled(110, 520, 520, (0, 0.4, 0.2)), 1, 3, 0.5), 0.69, 0.74), paint.between(broad, 0.48, 0.62))
    rubbed = scuffed(paint, patchy, 3.0, wear)
    crevice = paint.between(paint.shut(6), 0.3, 0.88, 1.0, 0.0)
    color = paint.mix(paint.between(broad, 0.3, 0.72), tone, tuple(value * 1.5 for value in tone))
    color = paint.mix(paint.times(rubbed, 0.55), color, tuple(value * 3.4 for value in tone))
    color = paint.mix(paint.times(nicks, 0.5), color, tuple(value * 4 for value in tone))
    color = paint.mix(paint.times(crevice, 0.55), color, (0.02, 0.016, 0.012))
    gloss = paint.add(paint.between(broad, 0.3, 0.7, rough - 0.05, rough + 0.06), paint.add(paint.times(rubbed, -0.14), paint.times(crevice, 0.2)))
    color, gloss = handled(paint, color, gloss, crevice, tone, dust)
    height = paint.add(paint.times(pebble, 1.1 * grain), paint.times(nicks, -2.0))
    for image, low, high, side, *ink in marks:
        etched_ = paint.picture(image, low, high, side)
        height = paint.add(height, paint.times(etched_, -4.0))
        color = paint.mix(paint.times(etched_, 0.9), color, ink[0] if ink else (0.006, 0.006, 0.006))
    return paint.finish(color, gloss, 0.0, height, 0.05, soft)


def plain(name, tone, rough, metal):
    paint = Paint(name)
    grit = paint.noise(paint.scaled(1, 1, 1), 900, 3)
    return paint.finish(paint.mix(grit, tone, tuple(value * 0.7 for value in tone)), paint.add(rough, paint.times(grit, 0.12)), metal, grit, 0.02, 0.3)


def etched(name, lines, low, high, side, fine=14):
    wide, tall = int((high[0] - low[0]) * fine), int((high[1] - low[1]) * fine)
    held = np.zeros((tall, wide), np.float32)
    for words, x, z, size in lines:
        curve = bpy.data.curves.new(name, 'FONT')
        curve.body, curve.size, curve.align_x = words, size, 'CENTER'
        item = bpy.data.objects.new(name, curve)
        mesh = bpy.data.meshes.new_from_object(item)
        mesh.calc_loop_triangles()
        spots = np.array([vert.co[:2] for vert in mesh.vertices], np.float32)
        if not len(spots):
            continue
        spots[:, 0] *= -side or 1
        spots = (spots + np.array([x - low[0], z - low[1]])) * fine
        for corners in mesh.loop_triangles:
            a, b, c = (spots[i] for i in corners.vertices)
            left, right = max(0, int(min(a[0], b[0], c[0]))), min(wide, int(max(a[0], b[0], c[0])) + 2)
            under, over = max(0, int(min(a[1], b[1], c[1]))), min(tall, int(max(a[1], b[1], c[1])) + 2)
            area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if left >= right or under >= over or abs(area) < 1e-9:
                continue
            px, py = np.meshgrid(np.arange(left, right) + 0.5, np.arange(under, over) + 0.5)
            u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area
            v = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area
            held[under:over, left:right] = np.maximum(held[under:over, left:right], (u >= 0) & (v >= 0) & (u + v <= 1))
        bpy.data.objects.remove(item)
    soft = sum(np.roll(held, (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9
    return pack.picture(name, np.repeat(soft[:, :, None], 4, axis=2), True), low, high, side
