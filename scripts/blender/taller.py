"""Herramientas para levantar los monumentos en Blender (`hitos.py`).

Cada monumento se levanta en sus propios ejes, en metros: x a lo largo de la fachada,
hacia la derecha de quien la mira desde fuera; y hacia dentro; z hacia arriba, con el
cero en el suelo. Las caras van en el sentido contrario a las agujas del reloj vistas
desde fuera, porque la página sólo pinta ese lado.
"""

import math

import bpy

PALETA = {
    # nombre: (color, textura)
    'crema': ('#eddcb8', 'lisa'),
    'moldura': ('#d9bd88', 'lisa'),
    'blanco': ('#efece4', 'lisa'),
    'ocre': ('#e2bd6c', 'lisa'),
    'piedra': ('#c9aa7a', 'piedra'),
    'piedra-oscura': ('#a98c63', 'piedra'),
    'tapial': ('#cba478', 'piedra'),
    'zocalo': ('#a89880', 'piedra'),
    'hormigon': ('#c2baa8', 'lisa'),
    'anden': ('#d5d0c4', 'lisa'),
    'teja': ('#a8684a', 'teja'),
    'teja-parda': ('#a08058', 'teja'),
    'azul': ('#35406f', 'lisa'),
    'nervio': ('#dcd6c8', 'lisa'),
    'hueco': ('#3b3733', 'lisa'),
    'cristal': ('#5b7180', 'lisa'),
    'madera': ('#6b4429', 'lisa'),
    'hierro': ('#3a3d40', 'lisa'),
    'acero': ('#dfe2e2', 'lisa'),
    'granate': ('#84605a', 'lisa'),
    'terraza': ('#c9b79a', 'lisa'),
    'asfalto': ('#77756f', 'lisa'),
    'verde': ('#3f6656', 'lisa'),
    'rojo': ('#c1272d', 'lisa'),
    'amarillo': ('#f2c230', 'lisa'),
    'marino': ('#26489b', 'lisa'),
}


def lineal(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def material(nombre):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    n = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = lineal(PALETA[nombre][0])
    n.inputs['Roughness'].default_value = 0.9
    m.diffuse_color = lineal(PALETA[nombre][0])
    return m


class Forma:
    """Una lista de caras de color. Se junta con otras y acaba en una malla."""

    def __init__(self, caras=()):
        self.caras = list(caras)  # (color, [(x, y, z), …])

    def __add__(self, otra):
        return Forma(self.caras + otra.caras)

    def con(self, f):
        return Forma((c, [f(*p) for p in v]) for c, v in self.caras)

    def mueve(self, x=0, y=0, z=0):
        return self.con(lambda a, b, c: (a + x, b + y, c + z))

    def gira(self, grados):
        k, s = math.cos(math.radians(grados)), math.sin(math.radians(grados))
        return self.con(lambda a, b, c: (a * k - b * s, a * s + b * k, c))

    def espejo(self):
        return Forma((c, [(-x, y, z) for x, y, z in reversed(v)]) for c, v in self.caras)


def junta(*formas):
    return Forma([c for f in formas for c in f.caras])


def prisma(planta, z0, z1, color, tapa=None, fondo=None, sin=()):
    """Paredes sobre una planta en sentido contrario a las agujas; `sin`, las que no se ven."""
    n = len(planta)
    alto = z1 if callable(z1) else lambda x, y: z1
    caras = [
        (color, [(*planta[i], z0), (*planta[(i + 1) % n], z0)]
         + [(*planta[(i + 1) % n], alto(*planta[(i + 1) % n])), (*planta[i], alto(*planta[i]))])
        for i in range(n)
        if i not in sin
    ]
    if tapa:
        caras.append((tapa, [(*p, alto(*p)) for p in planta]))
    if fondo:
        caras.append((fondo, [(*p, z0) for p in reversed(planta)]))
    return Forma(caras)


def caja(x0, x1, y0, y1, z0, z1, color, tapa=True, fondo=False, sin=()):
    """Un cajón. Lados: 0 delante, 1 derecha, 2 detrás, 3 izquierda."""
    p = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    t = color if tapa is True else tapa or None
    return prisma(p, z0, z1, color, t, color if fondo else None, sin)


def cuatro_aguas(x0, x1, y0, y1, z, alto, color='teja', vuelo=0.5, canto='moldura'):
    """Tejado a cuatro aguas, con alero."""
    x0, x1, y0, y1 = x0 - vuelo, x1 + vuelo, y0 - vuelo, y1 + vuelo
    ancho, fondo = x1 - x0, y1 - y0
    k = min(ancho, fondo) / 2
    if ancho >= fondo:
        a, b = (x0 + k, (y0 + y1) / 2, z + alto), (x1 - k, (y0 + y1) / 2, z + alto)
    else:
        a, b = ((x0 + x1) / 2, y0 + k, z + alto), ((x0 + x1) / 2, y1 - k, z + alto)
    p = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    if ancho >= fondo:
        aguas = [[p[0], p[1], b, a], [p[1], p[2], b], [p[2], p[3], a, b], [p[3], p[0], a]]
    else:
        aguas = [[p[0], p[1], a], [p[1], p[2], b, a], [p[2], p[3], b], [p[3], p[0], a, b]]
    # dos puntos en el mismo sitio (planta cuadrada) dejarían una cara torcida
    aguas = [[q for i, q in enumerate(v) if q != v[i - 1]] for v in aguas]
    return Forma([(color, v) for v in aguas]) + caja(
        x0, x1, y0, y1, z - 0.22, z, canto, tapa=False, fondo=True
    )


def dos_aguas(x0, x1, y0, y1, z, alto, color='teja', pared='crema', vuelo=0.4, a_lo='y'):
    """Tejado a dos aguas; la cumbrera va a lo largo de `a_lo`."""
    if a_lo == 'x':
        f = dos_aguas(y0, y1, -x1, -x0, z, alto, color, pared, vuelo)
        return f.con(lambda a, b, c: (-b, a, c))
    m = (x0 + x1) / 2
    pend = alto / (m - x0)
    e0, e1, b = x0 - vuelo, x1 + vuelo, z - pend * vuelo
    return Forma(
        [
            (color, [(e0, y1, b), (e0, y0, b), (m, y0, z + alto), (m, y1, z + alto)]),
            (color, [(e1, y0, b), (e1, y1, b), (m, y1, z + alto), (m, y0, z + alto)]),
            (pared, [(x0, y0, z), (x1, y0, z), (m, y0, z + alto)]),
            (pared, [(x1, y1, z), (x0, y1, z), (m, y1, z + alto)]),
        ]
    )


def torno(perfil, n, color, giro=0.5, tapa=False):
    """Un perfil (radio, z[, color del tramo siguiente]) girado en `n` caras."""
    P = lambda r, z, i: (
        r * math.cos((i + giro) / n * math.tau), r * math.sin((i + giro) / n * math.tau), z)
    caras = []
    for a, b in zip(perfil, perfil[1:]):
        c = a[2] if len(a) > 2 else color
        for i in range(n):
            v = [P(a[0], a[1], i), P(a[0], a[1], i + 1), P(b[0], b[1], i + 1), P(b[0], b[1], i)]
            if a[0] < 1e-6:
                v = [v[0], v[2], v[3]]
            elif b[0] < 1e-6:
                v = v[:3]
            caras.append((c, v))
    if tapa:
        r, z = perfil[-1][:2]
        caras.append((color, [P(r, z, i) for i in range(n)]))
    return Forma(caras)


def medio_punto(ancho, alto, n=6):
    """Contorno de un hueco acabado en arco, en x–z, desde abajo a la izquierda."""
    r = ancho / 2
    return [(-r, 0), (r, 0)] + [
        (r * math.cos(math.pi * i / n), alto - r + r * math.sin(math.pi * i / n))
        for i in range(n + 1)
    ]


def lamina(contorno, color, y=-0.04):
    """Un contorno en x–z pegado a una pared que mira hacia fuera (−y)."""
    return Forma([(color, [(x, y, z) for x, z in contorno])])


def hueco(ancho, alto, arco=False, color='hueco', marco='moldura', grueso=0.22, y=-0.03, n=6):
    """Una ventana o una puerta: el marco y, delante de él, el hueco."""
    c = medio_punto(ancho, alto, n) if arco else [
        (-ancho / 2, 0), (ancho / 2, 0), (ancho / 2, alto), (-ancho / 2, alto)]
    f = lamina(c, color, y - 0.05)
    if marco:
        g = (ancho + 2 * grueso, alto + grueso)
        m = medio_punto(*g, n) if arco else [
            (-g[0] / 2, 0), (g[0] / 2, 0), (g[0] / 2, g[1]), (-g[0] / 2, g[1])]
        f = lamina(m, marco, y) + f
    return f


class Monumento:
    def __init__(self, nombre, x, y, giro, alto, **mas):
        self.ficha = {
            'nombre': nombre, 'x': round(x, 2), 'y': round(y, 2), 'giro': round(giro, 5),
            'alto': alto, 'metro': False, 'mudo': False,
            'apoyo': 'suelo', 'oculta': [], **mas,
        }
        self.col = bpy.data.collections.new(nombre)
        bpy.context.scene.collection.children.link(self.col)

    def pon(self, nombre, forma, sitios=((0, 0, 0, 0),)):
        """Una malla y dónde va: (x, y, z, grados). Las repetidas comparten malla."""
        indice, verts, caras, colores = {}, [], [], []
        for color, v in forma.caras:
            f = []
            for p in v:
                k = tuple(round(c * 100) for c in p)
                if k not in indice:
                    indice[k] = len(verts)
                    verts.append([c / 100 for c in k])
                if indice[k] not in f:
                    f.append(indice[k])
            if len(f) > 2:
                caras.append(f)
                colores.append(color)
        malla = bpy.data.meshes.new(f'{self.ficha["nombre"]} · {nombre}')
        malla.from_pydata(verts, [], caras)
        usados = list(dict.fromkeys(colores))
        for c in usados:
            malla.materials.append(material(c))
        for p, c in zip(malla.polygons, colores):
            p.material_index = usados.index(c)
        malla.update()
        for x, y, z, g in sitios:
            o = bpy.data.objects.new(nombre, malla)
            o.location = (x, y, z)
            o.rotation_euler.z = math.radians(g)
            self.col.objects.link(o)
