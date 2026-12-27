"""Los monumentos y edificios singulares de la ciudad gemela.

    npm run build:ciudad-hitos

Abre Blender sin ventana, levanta cada uno y escribe sus mallas en el JSON que se le
diga; `scripts/build-ciudad-hitos.ts` lo empaqueta para la página. Con `--mira carpeta`
saca además una imagen de cada uno, y con `--blend fichero` guarda la escena.

La planta sale de los contornos del Catastro que ya publica `edificios.bin` y de medir
sobre la ortofoto del PNOA de 2024. Nada de lo que se guarda aquí sale de OpenStreetMap, para
no mezclar su licencia: la página ajusta las paradas y el puente nuevo a la vía y a la calle. El aspecto, de mirar fotografías de Wikimedia Commons
(`scripts/lib/ciudad/hitos.ts` dice de quién son); no se copia ninguna. Las alturas están
estimadas en esas fotografías, por proporción con la planta: no hay medidas.

Dónde está el cero de cada uno lo dice su `apoyo`: el suelo medio, el tablero del puente
nuevo, la orilla más alta del viejo o la vía.
"""

import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True  # lo compilado lleva dentro la ruta de esta máquina
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from taller import *  # noqa: E402, F403


def rumbo(a, b):
    return math.atan2(b[1] - a[1], b[0] - a[0])


def iglesia():
    planta = [(-608.5, 3641.5), (-567.25, 3624.5), (-557.25, 3648.75), (-598.5, 3665.75)]
    s, n = planta[1], planta[2]  # la fachada mira al este: a la izquierda, el sur
    m = Monumento("Església de l'Assumpció", (s[0] + n[0]) / 2, (s[1] + n[1]) / 2, rumbo(s, n), 33,
                  oculta=[planta])
    # la nave, las capillas y el crucero
    nave = junta(
        caja(-13, 13, 3, 44.5, 0, 7.6, 'tapial', tapa=False, sin=(0,)),
        # las capillas, a los dos lados de la nave
        Forma([
            ('teja-parda', [(-13.3, 19, 7.5), (-13.3, 3, 7.5), (-7.6, 3, 10.4), (-7.6, 19, 10.4)]),
            ('teja-parda', [(13.3, 3, 7.5), (13.3, 19, 7.5), (7.6, 19, 10.4), (7.6, 3, 10.4)]),
        ]),
        caja(-7.6, 7.6, 3, 34, 10.3, 13.8, 'tapial', tapa=False, sin=(0,)),
        dos_aguas(-7.6, 7.6, 3, 34, 13.8, 3, 'teja-parda', 'tapial'),
        caja(-13, 13, 18.6, 31.6, 7.6, 13.4, 'tapial', tapa=False),
        dos_aguas(-13, 13, 18.6, 31.6, 13.4, 3, 'teja-parda', 'tapial', a_lo='x'),
        # el ábside y, rodeándolo, la galería baja
        caja(-7.6, 7.6, 31.6, 39, 7.6, 11.6, 'tapial', tapa=False, sin=(0,)),
        cuatro_aguas(-7.6, 7.6, 31.6, 39, 11.6, 2.4, 'teja-parda'),
        cuatro_aguas(-13, 13, 31.8, 44.5, 7.6, 3, 'teja-parda', 0.3),
    )
    m.pon('nave', nave)
    contrafuerte = caja(-0.5, 0.5, -2.8, 2.8, 7.4, 11.4, 'tapial', tapa=False) + dos_aguas(
        -0.5, 0.5, -2.8, 2.8, 11.4, 0.4, 'teja-parda', 'tapial', 0.15)
    m.pon('contrafuerte', contrafuerte.gira(90),
          [(x, y, 0, 0) for x in (-10.2, 10.2) for y in (8.5, 12, 15.5)])
    # la cúpula
    r = 7.1
    perfil = [(r * math.cos(a), 21.4 + 8.6 * math.sin(a)) for a in
              [math.radians(d) for d in (0, 14, 28, 42, 56, 70, 82, 90)]]
    m.pon('cúpula', junta(
        torno([(7, 14.5), (7, 20.6), (7.7, 20.8), (7.7, 21.3), (r, 21.4)], 24, 'crema'),
        torno(perfil, 24, 'azul'),
        torno([(0.5, 29.8), (0.45, 30.8), (0.12, 31), (0.08, 32.6), (0, 32.7)], 6, 'nervio'),
    ), [(0, 25.3, 0, 0)])
    # dieciséis nervios, de dos en dos
    nervio = []
    for u in (-0.42, 0.42):
        for (r0, z0), (r1, z1) in zip(perfil[:-1], perfil[1:]):
            nervio.append(('nervio', [
                (r0 + 0.12, u - 0.15, z0), (r0 + 0.12, u + 0.15, z0),
                (r1 + 0.12, u + 0.15, z1 + 0.1), (r1 + 0.12, u - 0.15, z1 + 0.1)]))
    m.pon('nervios', Forma(nervio), [(0, 25.3, 0, i * 45) for i in range(8)])
    ventana = hueco(1.3, 3.2, True, 'cristal').mueve(0, -6.95, 16.4)
    m.pon('ventana del tambor', ventana, [(0, 25.3, 0, i * 45) for i in range(8)])
    # la fachada
    f = junta(
        caja(-13.1, 13.1, 0, 3.6, 0, 13.6, 'crema', tapa=False),
        caja(-13.4, 13.4, -0.35, 3.9, 0, 1.1, 'zocalo', sin=(2,)),
        caja(-13.5, 13.5, -0.5, 4, 13.6, 14.3, 'moldura', fondo=True),
        caja(-6.4, 6.4, 0.4, 3.4, 14.3, 19, 'crema', tapa='moldura'),
        caja(-6.6, 6.6, 0.2, 3.6, 19, 19.35, 'moldura', fondo=True),
        # frontón
        Forma([('crema', [(-7.6, -0.2, 14.3), (7.6, -0.2, 14.3), (0, -0.2, 17.6)])]),
        caja(-0.25, 0.25, 1.6, 2.1, 19.3, 21.6, 'blanco', sin=()),
        caja(-0.8, 0.8, 1.7, 2, 20.6, 20.9, 'blanco', fondo=True),
    )
    for s_ in (1, -1):
        t = Forma([
            ('moldura', [(0, -0.6, 17.6), (0, -0.6, 18.3), (-8.6, -0.6, 14.6), (-8.6, -0.6, 14.2)]),
            ('moldura', [(0, -0.6, 18.3), (0, 0.5, 18.3), (-8.6, 0.5, 14.6), (-8.6, -0.6, 14.6)]),
        ])
        f = f + (t if s_ == 1 else t.espejo())
    oculo = [(0.95 * math.cos(i / 12 * math.tau), 15.6 + 0.95 * math.sin(i / 12 * math.tau)) for i in range(12)]
    marco = [(x * 1.3, 15.6 + (z - 15.6) * 1.3) for x, z in oculo]
    f = f + lamina(marco, 'moldura', -0.24) + lamina(oculo, 'hueco', -0.3)
    # la puerta
    f = f + junta(
        caja(-2.6, 2.6, -0.45, 0, 0, 6.2, 'moldura', sin=(2,)),
        Forma([('moldura', [(-3, -0.6, 6.2), (3, -0.6, 6.2), (0, -0.6, 8)]),
               ('moldura', [(3, -0.6, 6.2), (3, 0, 6.2), (0, 0, 8), (0, -0.6, 8)]),
               ('moldura', [(-3, 0, 6.2), (-3, -0.6, 6.2), (0, -0.6, 8), (0, 0, 8)])]),
        hueco(2.5, 4.9, True, 'madera', 'crema', 0.35, -0.47),
    )
    m.pon('fachada', f)
    m.pon('pilastra', caja(-0.65, 0.65, -0.28, 0, 1.1, 13.6, 'moldura', tapa=False, sin=(2,)),
          [(x, 0, 0, 0) for x in (-12.2, -6.9, 6.9, 12.2)])
    # las torres, iguales
    t = junta(
        caja(-3.1, 3.1, -3.1, 3.1, 14.3, 18.6, 'crema', tapa=False),
        caja(-3.4, 3.4, -3.4, 3.4, 18.6, 19.1, 'moldura', fondo=True),
        caja(-2.75, 2.75, -2.75, 2.75, 19.1, 24.6, 'crema', tapa=False),
        caja(-3.3, 3.3, -3.3, 3.3, 24.6, 25.3, 'moldura', fondo=True),
        caja(-1.75, 1.75, -1.75, 1.75, 25.3, 28.6, 'crema', tapa=False),
        caja(-2.15, 2.15, -2.15, 2.15, 28.6, 29, 'moldura', fondo=True),
        torno([(1.9, 29), (1.5, 29.8), (0.7, 30.3), (0.45, 31), (0.1, 31.2), (0.07, 33), (0, 33)],
              8, 'moldura'),
        caja(-0.45, 0.45, -0.05, 0.05, 32.2, 32.32, 'hierro', fondo=True),
    )
    m.pon('torre', t, [(-9.7, 3.1, 0, 0), (9.7, 3.1, 0, 0)])
    lado = junta(
        hueco(1.5, 3.7, True, 'hueco', 'moldura', 0.25, -2.78).mueve(0, 0, 19.9),
        hueco(0.95, 2.2, True, 'hueco', 'moldura', 0.18, -1.78).mueve(0, 0, 25.6),
        *[caja(x - 0.3, x + 0.3, -2.95, -2.7, 19.1, 24.6, 'moldura', tapa=False, sin=(2,)) for x in (-2.3, 2.3)],
        *[caja(x - 0.22, x + 0.22, -2.6, -2.16, 25.3, 26.5, 'moldura') for x in (-2.4, 2.4)],
    )
    m.pon('lado de la torre', lado, [(x, 3.1, 0, g) for x in (-9.7, 9.7) for g in (0, 90, 180, 270)])
    reloj = [(0.75 * math.cos(i / 12 * math.tau), 16.5 + 0.75 * math.sin(i / 12 * math.tau)) for i in range(12)]
    m.pon('reloj', lamina(reloj, 'blanco', -3.15), [(x, 3.1, 0, 0) for x in (-9.7, 9.7)])
    return m


def en_planta(m, puntos):
    """De los ejes de la ciudad a los del monumento."""
    f, k, n = m.ficha, math.cos(m.ficha['giro']), math.sin(m.ficha['giro'])
    v = [(x - f['x'], y - f['y']) for x, y in puntos]
    return [(round(a * k + b * n, 2), round(b * k - a * n, 2)) for a, b in v]


def faldon(planta, z, color, canto='moldura', grueso=0.25):
    """Un tejado de una sola agua: `z(x, y)` tiene que ser un plano."""
    return Forma(
        [(color, [(*p, z(*p)) for p in planta])]
        + [(canto, [(*a, z(*a) - grueso), (*b, z(*b) - grueso), (*b, z(*b)), (*a, z(*a))])
           for a, b in zip(planta, planta[1:] + planta[:1])])


def ayuntamiento():
    n, s = (-518.3, 3612.6), (-524, 3598.9)  # mira a la plaza, al oeste: a la izquierda, el norte
    m = Monumento('Ayuntamiento', (n[0] + s[0]) / 2, (n[1] + s[1]) / 2, rumbo(n, s), 20,
                  oculta=[[(-526, 3598), (-509, 3590), (-500, 3590), (-498, 3612), (-518, 3617)]])
    t0, t1, x1 = -7.4, -2.7, 7.4  # la torre y el cuerpo
    # detrás, sin fotografías: los volúmenes del Catastro, lisos
    m.pon('detrás', junta(
        prisma(en_planta(m, [(-519, 3601), (-506.5, 3595.25), (-500.5, 3608.75), (-513, 3614.5)]),
               0, 12.4, 'crema', 'terraza'),
        prisma(en_planta(m, [(-512.5, 3594), (-502.5, 3589), (-494.2, 3607.8),
                             (-500.6, 3608.9), (-506.5, 3595.25), (-511.8, 3597.7)]), 0, 9.6, 'crema', 'terraza'),
        # el ala que sigue por la calle del sur, con teja
        caja(3.4, x1, 5.2, 12.6, 0, 9.6, 'ocre', tapa=False, sin=(0,)),
        faldon([(3.2, 5), (x1 + 0.4, 5), (x1 + 0.4, 12.9), (3.2, 12.9)], lambda x, y: 9.85 + (x1 + 0.4 - x) * 0.4, 'teja'),
    ))
    cuerpo = junta(
        caja(t1, x1, 0, 5.2, 0, 9.6, 'ocre', tapa=False, sin=(3,)),
        caja(t1, x1 + 0.12, -0.12, 5.2, 0, 1.2, 'zocalo', sin=(2, 3)),
        caja(t1, x1 + 0.2, -0.2, 5.2, 4.55, 4.85, 'moldura', fondo=True, sin=(2, 3)),
        caja(t1, x1 + 0.45, -0.45, 5.2, 9.6, 10, 'moldura', fondo=True, sin=(2, 3)),
        Forma([
            ('teja', [(t1, -0.6, 10), (x1 + 0.6, -0.6, 10), (x1 - 2.4, 2.6, 11.9), (t1, 2.6, 11.9)]),
            ('teja', [(x1 + 0.6, -0.6, 10), (x1 + 0.6, 5.4, 10), (x1 - 2.4, 2.6, 11.9)]),
            ('teja', [(x1 + 0.6, 5.4, 10), (t1, 5.4, 10), (t1, 2.6, 11.9), (x1 - 2.4, 2.6, 11.9)]),
        ]),
    )
    m.pon('cuerpo', cuerpo)
    centro = (t1 + x1) / 2
    puertas = [centro - 3.2, centro, centro + 3.2]
    m.pon('puerta', hueco(1.6, 3.2, True, 'madera', 'piedra', 0.3, -0.14), [(x, 0, 0, 0) for x in puertas])
    m.pon('balconera', hueco(1.2, 2.7, False, 'cristal', 'moldura', 0.22), [(x, 0, 4.95, 0) for x in (puertas[0], puertas[2])])
    remate = Forma([('moldura', [(-1.9, -0.3, 9.9), (1.9, -0.3, 9.9), (1.3, -0.3, 11.2), (0, -0.3, 12), (-1.3, -0.3, 11.2)]),
                    ('moldura', [(1.9, 0.3, 9.9), (-1.9, 0.3, 9.9), (-1.3, 0.3, 11.2), (0, 0.3, 12), (1.3, 0.3, 11.2)])])
    for a, b in zip([(1.9, 9.9), (1.3, 11.2), (0, 12), (-1.3, 11.2)], [(1.3, 11.2), (0, 12), (-1.3, 11.2), (-1.9, 9.9)]):
        remate.caras.append(('moldura', [(a[0], -0.3, a[1]), (a[0], 0.3, a[1]), (b[0], 0.3, b[1]), (b[0], -0.3, b[1])]))
    m.pon('ventana central', hueco(2, 3.5, True, 'cristal', 'blanco', 0.4, -0.05).mueve(0, 0, 4.95) + remate, [(centro, 0, 0, 0)])
    # el balcón corrido
    m.pon('balcón', junta(
        caja(-4.6, 4.6, -1.05, 0, 4.7, 4.92, 'piedra', fondo=True, sin=(2,)),
        caja(-4.6, 4.6, -1.05, -0.98, 5.85, 5.95, 'hierro', fondo=True),
        *[caja(x - 0.03, x + 0.03, -1.05, 0, 5.85, 5.95, 'hierro', fondo=True) for x in (-4.57, 4.57)],
    ), [(centro, 0, 0, 0)])
    m.pon('barrote', caja(-0.03, 0.03, -1.04, -0.98, 4.92, 5.85, 'hierro', tapa=False),
          [(centro - 4.5 + i * 0.45, 0, 0, 0) for i in range(21)])
    asta = caja(-0.04, 0.04, -0.04, 0.04, 0, 3.4, 'blanco').con(lambda x, y, z: (x, y - z * 0.45, z))
    def bandera(*franjas):
        f = Forma()
        for c, a, b in franjas:
            q = [(0.03, -1.44, a), (1.5, -1.5, a - 0.25), (1.5, -1.5, b - 0.25), (0.03, -1.44, b)]
            f = f + Forma([(c, q), (c, q[::-1])])
        return asta + f
    for x, franjas in (
        (-1.6, [('rojo', 2.2, 2.45), ('amarillo', 2.45, 2.95), ('rojo', 2.95, 3.2)]),
        (0, [('amarillo', 2.2, 2.45), ('rojo', 2.45, 2.7), ('amarillo', 2.7, 2.95), ('rojo', 2.95, 3.2)]),
        (1.6, [('marino', 2.2, 3.2)]),
    ):
        m.pon('bandera', bandera(*franjas), [(centro + x, -1, 5.1, 0)])
    # la torre, en la esquina norte
    m.pon('torre', junta(
        caja(t0, t1, -0.25, 4.6, 0, 14.6, 'ocre', tapa=False),
        caja(t0 - 0.12, t1 + 0.12, -0.37, 4.6, 0, 1.2, 'zocalo', sin=(2,)),
        caja(t0 - 0.2, t1 + 0.2, -0.45, 4.8, 10.2, 10.6, 'moldura', fondo=True),
        caja(t0 - 0.3, t1 + 0.3, -0.55, 4.9, 14.6, 15, 'moldura', fondo=True),
        cuatro_aguas(t0, t1, -0.25, 4.6, 15.2, 2, 'teja', 0.6),
        torno([(0.18, 17), (0.12, 17.6), (0.25, 17.8), (0, 18.7)], 6, 'moldura').mueve((t0 + t1) / 2, 2.17),
    ))
    m.pon('pináculo', torno([(0.22, 0), (0.12, 0.35), (0.24, 0.6), (0, 1.3)], 6, 'moldura'),
          [(x, y, 15, 0) for x in (t0 - 0.3, t1 + 0.3) for y in (-0.55, 4.9)])
    par = hueco(0.8, 2.2, True, 'hueco', 'moldura', 0.16, 0)
    m.pon('ventanas de la torre', par.mueve(-0.6) + par.mueve(0.6), [
        ((t0 + t1) / 2, -0.28, 11.4, 0), (t1 + 0.03, 2.2, 11.4, 90), (t0 - 0.03, 2.2, 11.4, 270),
        ((t0 + t1) / 2, 4.63, 11.4, 180)])
    m.pon('ventana de la torre', hueco(1.1, 2.4, False, 'cristal', 'moldura', 0.2, 0),
          [((t0 + t1) / 2, -0.28, z, 0) for z in (1.7, 5.3)])
    m.pon('ventana del lado', hueco(1, 1.9, False, 'cristal', 'moldura', 0.18), [(x1, 2.6, z, 90) for z in (1.6, 5.7)])
    return m


def castillo():
    m = Monumento('Castell de Riba-roja', -383, 3718, 0, 17,
                  oculta=[[(-406, 3728), (-390, 3700), (-385, 3700), (-353, 3710), (-374, 3742)]])
    L = lambda p: en_planta(m, p)
    a, b, c, d = L([(-389.4, 3722.6), (-376, 3708.3), (-382.1, 3700.8), (-396.7, 3712.1)])
    lado = math.dist(a, b)
    # la sala: a lo largo de a→b, que mira al río; el tejado baja hacia la calle
    giro = math.degrees(rumbo(b, a))
    ux, uy = (a[0] - b[0]) / lado, (a[1] - b[1]) / lado
    fondo = 10.2
    en = lambda x, y, z=0: (b[0] + ux * x - uy * y, b[1] + uy * x + ux * y, z, giro)
    corte = 11.2
    m.pon('sala', junta(
        caja(0, corte, 0, fondo, 0, 11.2, 'tapial', tapa='terraza'),
        caja(0.6, 7.4, 3, fondo - 0.4, 11.2, 14, 'crema', tapa='terraza'),
        prisma([(corte, -0.5), (lado, -0.5), (lado, fondo), (corte, fondo)], 0,
               lambda x, y: 13.6 - (y + 0.5) * 0.42, 'piedra'),
        faldon([(corte - 0.3, -0.9), (lado + 0.4, -0.9), (lado + 0.4, fondo + 0.5), (corte - 0.3, fondo + 0.5)],
               lambda x, y: 13.85 - (y + 0.5) * 0.42, 'teja-parda', 'teja'),
    ), [en(0, 0)])
    gotica = junta(
        caja(-0.95, 0.95, -0.08, 0, 0, 2.5, 'moldura', sin=(2,)),
        *[hueco(0.62, 2.1, True, 'cristal', None, y=-0.06).mueve(x, 0, 0.2) for x in (-0.42, 0.42)],
    )
    m.pon('ventana gótica', gotica, [en(x, 0, 5.8) for x in (3.2, 8)])
    m.pon('ventana', hueco(0.9, 1.7, False, 'hueco', 'moldura', 0.12),
          [en(3.2, 0, 2.6), en(13.4, -0.5, 7.2), en(17, -0.5, 9), (*en(lado, 6, 6.4)[:3], giro + 90),
           (*en(lado, 2, 8.4)[:3], giro + 90)])
    # el cuerpo de poniente, a cuatro aguas
    p = L([(-404.5, 3727.5), (-403.5, 3718), (-391.2, 3720.1), (-389.4, 3722.6), (-392.25, 3731.75)])
    cx, cy = sum(q[0] for q in p) / 5, sum(q[1] for q in p) / 5
    q = [(cx + (x - cx) * 1.05, cy + (y - cy) * 1.05) for x, y in p]
    m.pon('poniente', junta(
        prisma(p, 0, 8.6, 'tapial'),
        Forma([('teja-parda', [(*q[i], 8.5), (*q[(i + 1) % 5], 8.5), (cx, cy, 11)]) for i in range(5)]),
    ))
    w = math.degrees(rumbo(p[0], p[1]))
    e1 = lambda t, z: (p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t, z, w)
    m.pon('puerta', hueco(2.6, 3.9, True, 'madera', 'piedra-oscura', 0.5), [e1(0.55, 0)])
    m.pon('ventana', hueco(0.9, 1.4, False, 'hueco', 'moldura', 0.15), [e1(t, 5.6) for t in (0.2, 0.55, 0.85)])
    # la parte baja, hacia la calle
    baja = L([(-403.5, 3718), (-399.7, 3710.7), (-389.6, 3701.3), (-383, 3703.4), (-395, 3712.7), (-390, 3719.3)])
    nx, ny = -uy, ux  # hacia la calle
    h = lambda x, y: 7.6 - max(-9, ((x - d[0]) * nx + (y - d[1]) * ny)) * 0.3
    m.pon('parte baja', junta(
        prisma(baja[:2] + [baja[4], baja[5]], 0, h, 'piedra'), faldon(baja[:2] + [baja[4], baja[5]], lambda x, y: h(x, y) + 0.2, 'teja'),
        prisma(baja[1:5], 0, h, 'piedra'), faldon(baja[1:5], lambda x, y: h(x, y) + 0.2, 'teja'),
    ))
    # el patio alto, con su muro a la calle, y el ala de levante
    ala = L([(-379.9, 3736.6), (-361.5, 3708.4), (-354.5, 3709), (-374.75, 3740)])
    largo = math.dist(ala[0], ala[1])
    vx, vy = (ala[1][0] - ala[0][0]) / largo, (ala[1][1] - ala[0][1]) / largo
    z = lambda x, y: 6.4 + ((x - ala[0][0]) * -vy + (y - ala[0][1]) * vx) * 0.24
    m.pon('ala de levante', prisma(ala, 0, z, 'tapial') + faldon(ala, lambda x, y: z(x, y) + 0.2, 'teja-parda', 'teja'))
    patio = L([(-391, 3728.4), (-389.4, 3722.6), (-376, 3708.3), (-370.8, 3713), (-366.8, 3716.6), (-379.9, 3736.6)])
    m.pon('patio', junta(
        prisma(patio, 0, 3, 'piedra', 'terraza'),
        prisma([patio[0], (patio[0][0] + 0.4, patio[0][1] - 0.5), (patio[5][0] + 0.4, patio[5][1] - 0.5), patio[5]], 3, 4.6, 'piedra', 'moldura'),
        prisma(L([(-376, 3708.3), (-361.5, 3708.4), (-366.8, 3716.6), (-370.8, 3713)]), 0, 6, 'tapial', 'terraza'),
    ))
    g = math.degrees(rumbo(ala[0], ala[1]))
    m.pon('ventana', hueco(1, 1.6, False, 'hueco', 'moldura', 0.15),
          [(ala[3][0] - vx * -t, ala[3][1] + vy * t, 2.4, g + 180) for t in (6, 13, 20, 27)])
    return m


def estacion():
    m = Monumento('Antiga Estació', -770.6, 3307.4, 0, 12.5, mudo=True,
                  oculta=[[(-777, 3305), (-764, 3305), (-764, 3315), (-777, 3315)]])
    m.pon('edificio', junta(
        caja(-5.4, 5.4, 0, 7, 0, 7.6, 'crema', tapa=False),
        caja(-5.5, 5.5, -0.1, 7.1, 0, 0.9, 'zocalo'),
        caja(-5.55, 5.55, -0.15, 7.15, 4, 4.25, 'moldura', fondo=True),
        cuatro_aguas(-5.4, 5.4, 0, 7, 7.75, 2.3, 'teja', 0.85),
    ))
    m.pon('puerta', hueco(1.4, 3, True, 'madera', 'moldura', 0.22), [(x, 0, 0, 0) for x in (-3.4, 0, 3.4)] + [(x, 7, 0, 180) for x in (-3.4, 0, 3.4)])
    m.pon('ventana', hueco(1.1, 1.8, False, 'cristal', 'moldura', 0.2),
          [(x, 0, 4.9, 0) for x in (-3.4, 0, 3.4)] + [(x, 7, 4.9, 180) for x in (-3.4, 0, 3.4)]
          + [(5.4, y, z, 90) for y in (2, 5) for z in (1.4, 4.9)] + [(-5.4, y, z, 270) for y in (2, 5) for z in (1.4, 4.9)])
    # la marquesina de acero, en el lado de los andenes
    m.pon('marquesina', junta(
        caja(-5.3, 5.3, -5, -0.2, 3.75, 3.95, 'acero', fondo=True),
        caja(-1.7, 1.7, -7.2, -5, 3.75, 3.95, 'acero', fondo=True),
        caja(-5.3, 5.3, -9.7, -7.2, 3.75, 3.95, 'acero', fondo=True)))
    m.pon('pilar', caja(-0.09, 0.09, -0.09, 0.09, 0, 3.75, 'acero', tapa=False),
          [(x, y, 0, 0) for x in (-5, -1.7, 1.7, 5) for y in (-4.6, -9.4)])
    return m


def puente_viejo():
    a, b = (-45, 3906), (-7, 3852)
    m = Monumento('Pont Vell', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rumbo(a, b), 5, apoyo='cauce')
    largo, w, luz, n = math.dist(a, b), 2.3, 7.2, 7
    pilas = [2.1, 3.3, 2.1, 2.1, 2.1, 2.1]
    margen = (largo - n * luz - sum(pilas)) / 2
    x, arcos, bases = -largo / 2 + margen, [], []
    for i in range(n):
        arcos.append(x)
        x += luz
        if i < n - 1:
            bases.append((x + pilas[i] / 2, pilas[i]))
            x += pilas[i]
    H, R, C, k = -11, -4.6, -1.7, 8  # el fondo, el arranque, la clave, los tramos de cada arco
    f = Forma()
    radio = (luz**2 / 4 + (C - R) ** 2) / (2 * (C - R))
    def alto(t):
        return C - radio + math.sqrt(radio**2 - (t - luz / 2) ** 2)
    # cada arco, igual: el frente a trozos, el intradós y las dos pilastras
    trozos = [luz * i / k for i in range(k + 1)]
    arco = Forma()
    for t, u in zip(trozos, trozos[1:]):
        za, zb = alto(t), alto(u)
        arco = arco + Forma([
            ('piedra', [(t, -w, za), (u, -w, zb), (u, -w, 0), (t, -w, 0)]),
            ('piedra', [(u, w, zb), (t, w, za), (t, w, 0), (u, w, 0)]),
            ('piedra-oscura', [(t, -w, za), (t, w, za), (u, w, zb), (u, -w, zb)]),
        ])
    arco = arco + Forma([
        ('piedra-oscura', [(0, w, H), (0, -w, H), (0, -w, R), (0, w, R)][::-1]),
        ('piedra-oscura', [(luz, -w, H), (luz, w, H), (luz, w, R), (luz, -w, R)][::-1]),
    ])
    m.pon('arco', arco, [(q, 0, 0, 0) for q in arcos])
    macizos = [(-largo / 2, margen)] + [(c - p / 2, p) for c, p in bases] + [(largo / 2 - margen, margen)]
    for i, (q, p) in enumerate(macizos):
        # los dos de los extremos se ven también de punta
        sin = (1,) if i == 0 else (3,) if i == len(macizos) - 1 else (1, 3)
        f = f + caja(q, q + p, -w, w, H, 0, 'piedra', tapa=False, sin=sin)
    f = f + junta(
        caja(-largo / 2, largo / 2, -w, w, -0.02, 0.05, 'terraza', sin=(0, 1, 2, 3)),
        *[caja(-largo / 2, largo / 2, y - 0.2, y + 0.2, -0.3, 0.9, 'moldura', fondo=True) for y in (-w, w)],
    )
    # las rampas que lo unen al camino: el modelo del terreno, de 40 m, no las tiene
    r = 16
    for s in (-1, 1):
        q = [(largo / 2, -w), (largo / 2 + r, -w), (largo / 2 + r, w), (largo / 2, w)]
        rampa = prisma(q, H, lambda x, y: -6 * (x - largo / 2) / r, 'piedra', 'terraza', sin=(3,))
        f = f + (rampa if s > 0 else rampa.gira(180))
    m.pon('macizos', f)
    for ancho in sorted({p for _, p in bases}):
        tajamar = Forma()
        for y in (-1, 1):
            v = [(-ancho / 2, 0), (0, -1.7), (ancho / 2, 0)]
            t = prisma(v, H, -2.2, 'piedra', sin=(2,)) + Forma([
                ('piedra-oscura', [(*v[0], -2.2), (*v[1], -2.2), (0, 0, -1.2)]),
                ('piedra-oscura', [(*v[1], -2.2), (*v[2], -2.2), (0, 0, -1.2)])])
            tajamar = tajamar + (t.mueve(0, -w) if y < 0 else t.gira(180).mueve(0, w))
        m.pon('tajamar', tajamar, [(c, 0, 0, 0) for c, p in bases if p == ancho])
    return m


def puente_nuevo():
    # el sitio, el giro y el largo se los da la página, de la calle que pasa por encima
    m = Monumento('Pont Nou', 4.4, 3907.9, 0, 7, apoyo='tablero', mudo=True)
    # algo más ancho que los 10,8 m de la ortofoto: por encima va la calzada del dibujo, de 11,
    # y va 1,21 m más alta que el tablero de la página
    l, w, z = 64, 5.9, 1.2
    m.pon('tablero', junta(
        caja(-l, l, -w, w, -0.45, -0.08, 'hormigon', fondo=True),
        *[caja(-l, l, y - 0.45, y + 0.45, -1.75, -0.45, 'hormigon', tapa=False, fondo=True) for y in (-3.6, -1.2, 1.2, 3.6)],
        *[caja(-l, l, y - 0.2, y + 0.2, -0.08, 0.25, 'hormigon') for y in (-w + 0.2, w - 0.2)],
        *[caja(-l, l, y - 0.04, y + 0.04, q, q + 0.08, 'verde', fondo=True) for y in (-w + 0.2, w - 0.2) for q in (0.65, 1.15)],
    ), [(0, 0, z, 0)])
    m.pon('poste', caja(-0.04, 0.04, -0.04, 0.04, 0.25, 1.15, 'verde', tapa=False),
          [(x, y, z, 0) for x in range(-62, 63, 4) for y in (-w + 0.2, w - 0.2)])
    m.pon('pila', junta(
        caja(-0.6, 0.6, -4, 4, -14, -2.45, 'hormigon', tapa=False),
        caja(-0.9, 0.9, -4.7, 4.7, -2.45, -1.75, 'hormigon', fondo=True)), [(x, 0, z, 0) for x in (-51, -25.5, 0, 25.5, 51)])
    farola = junta(torno([(0.09, 0.2), (0.06, 7)], 5, 'verde'),
                   caja(-0.07, 0.07, 0, 1.6, 6.9, 7.02, 'verde', fondo=True),
                   caja(-0.16, 0.16, 1.1, 1.9, 6.8, 6.95, 'blanco', fondo=True))
    m.pon('farola', farola, [(x, -w + 0.2, z, 0) for x in (-48, -16, 16, 48)] + [(x, w - 0.2, z, 180) for x in (-32, 0, 32)])
    return m


def parada(nombre, x, y, traver):
    m = Monumento(nombre, x, y, 0, 8, apoyo='via', metro=True)
    d0, d1, l, h = 3.9, 7.9, (24 if traver else 31), 1.2
    anden = junta(
        caja(-l, l, -d1, -d0, -2.5, h, 'anden'),
        caja(-l, l, -d0 - 0.5, -d0, h, h + 0.02, 'amarillo', sin=(0, 1, 2, 3)),
        caja(-l, l, -d1, -d1 + 0.06, h + 1.02, h + 1.1, 'hierro', fondo=True),
        caja(-l, l, -d1, -d1 + 0.06, h + 0.5, h + 0.55, 'hierro', fondo=True))
    lados = [(0, 0, 0, 0), (0, 0, 0, 180)]
    m.pon('andén', anden, lados)
    m.pon('poste', caja(-0.04, 0.04, -d1, -d1 + 0.07, h, h + 1.02, 'hierro', tapa=False),
          [(q, 0, 0, g) for q in range(-l + 1, l, 3) for g in (0, 180)])
    if traver:
        refugio = junta(
            caja(-1.75, 1.75, -d1 + 0.2, -d1 + 2.9, h, h + 3, 'blanco'),
            caja(-1.8, 5.4, -d1 + 0.1, -d1 + 3.4, h + 3, h + 3.22, 'blanco', fondo=True),
            hueco(1, 2.1, False, 'hueco', None).gira(180).mueve(0, -d1 + 2.9, h),
            caja(5, 5.14, -d1 + 0.3, -d1 + 0.44, h, h + 3, 'hierro', tapa=False),
            caja(5, 5.14, -d1 + 3, -d1 + 3.14, h, h + 3, 'hierro', tapa=False))
    else:
        refugio = junta(
            caja(-2.5, 2.5, -d1 + 0.3, -d1 + 1.1, h, h + 2.6, 'blanco'),
            caja(-3, 3, -d1 + 0.1, -d1 + 3.1, h + 2.9, h + 3.1, 'blanco', fondo=True),
            *[caja(q - 0.07, q + 0.07, -d1 + 2.6, -d1 + 2.74, h, h + 2.9, 'hierro', tapa=False) for q in (-2.6, 2.6)],
            caja(-0.06, 0.06, -d1 + 0.6, -d1 + 0.72, h + 2.6, h + 2.9, 'hierro', tapa=False))
    m.pon('refugio', refugio, lados)
    m.pon('rótulo', junta(
        *[caja(q - 0.05, q + 0.05, -d1 + 0.5, -d1 + 0.6, h, h + 2.5, 'hierro', tapa=False) for q in (-1.1, 1.1)],
        caja(-1.3, 1.3, -d1 + 0.48, -d1 + 0.62, h + 1.9, h + 2.5, 'rojo', fondo=True)),
        [(q, 0, 0, g) for q in (-14, 14) for g in (0, 180)])
    return m


def metro_riba_roja():
    return parada('Metro Riba-roja de Túria', 120, 3215.4, False)


def metro_traver():
    return parada('Metro Masia de Traver', 1234.6, 2685.6, True)


TODOS = [iglesia, castillo, ayuntamiento, puente_viejo, puente_nuevo, estacion, metro_riba_roja, metro_traver]



def vuelca(destino, monumentos):
    """Las mallas a enteros. Una cara de más de cuatro lados o que no es convexa, en triángulos."""
    paleta = [{'color': c, 'textura': t} for c, t in PALETA.values()]
    nombres = list(PALETA)
    piezas, cual, hitos = [], {}, []
    for m in monumentos:
        puestas = []
        for o in m.col.objects:
            d = o.data
            if d.name not in cual:
                d.calc_loop_triangles()
                tri = {}
                for t in d.loop_triangles:
                    tri.setdefault(t.polygon_index, []).append(list(t.vertices))
                caras = []
                for p in d.polygons:
                    c = nombres.index(d.materials[p.material_index].name)
                    v = list(p.vertices)
                    vistas = [v] if convexa([d.vertices[i].co for i in v], p.normal) else tri[p.index]
                    caras += [{'color': c, 'v': x} for x in vistas]
                cual[d.name] = len(piezas)
                piezas.append({'vertices': [round(c * 100) for v in d.vertices for c in v.co], 'caras': caras})
            puestas.append({
                'pieza': cual[d.name], **{k: round(v * 100) for k, v in zip('xyz', o.location)},
                'giro': round(o.rotation_euler.z / math.tau * 256) % 256,
            })
        hitos.append({**m.ficha, 'puestas': puestas})
    with open(destino, 'w', encoding='utf8') as f:
        json.dump({'paleta': paleta, 'piezas': piezas, 'hitos': hitos}, f, ensure_ascii=False)


def convexa(p, n):
    k = len(p)
    return all((p[(i + 1) % k] - p[i]).cross(p[(i + 2) % k] - p[(i + 1) % k]).dot(n) > -1e-6 for i in range(k))


def mira(m, carpeta, nombre, desde, hacia, lente=35):
    e = bpy.context.scene
    for c in e.collection.children:
        c.hide_render = c is not m.col
    cam = e.camera
    cam.location = desde
    cam.data.lens = lente
    cam.rotation_euler = (Vector(hacia) - Vector(desde)).to_track_quat('-Z', 'Y').to_euler()
    e.render.filepath = os.path.join(carpeta, nombre + '.png')
    bpy.ops.render.render(write_still=True)


VISTAS = {
    "Església de l'Assumpció": [('iglesia-1', (-13, -34, 1.7), (1, 3, 14), 24),
                                ('iglesia-2', (52, -42, 34), (0, 18, 13), 40),
                                ('iglesia-3', (-55, 62, 40), (0, 20, 12), 40)],
    'Castell de Riba-roja': [('castillo-1', (26, 62, 16), (-2, 0, 6), 42), ('castillo-2', (-60, -34, 26), (-2, 0, 5), 42),
                             ('castillo-3', (4, -2, 95), (3, 0, 0), 50)],
    'Ayuntamiento': [('ayunt-1', (4, -25, 2), (0, 0, 8), 28), ('ayunt-2', (24, -26, 22), (1, 4, 7), 40),
                     ('ayunt-3', (-32, 22, 24), (0, 6, 7), 40)],
    'Pont Vell': [('vell-1', (12, -45, -4), (0, 0, -4), 30), ('vell-2', (50, -40, 14), (0, 0, -4), 34)],
    'Pont Nou': [('nou-1', (30, -50, -5), (0, 0, -3), 24), ('nou-2', (70, -16, 6), (0, 0, 0), 30)],
    'Antiga Estació': [('estacio-1', (-14, -22, 3), (0, 0, 4), 30), ('estacio-2', (18, -20, 16), (0, 0, 4), 36)],
    'Metro Riba-roja de Túria': [('metro-1', (16, -22, 9), (0, 0, 1.5), 32)],
    'Metro Masia de Traver': [('traver-1', (16, 22, 9), (0, 0, 1.5), 32)],
}


def prepara():
    e = bpy.context.scene
    e.render.engine = 'BLENDER_WORKBENCH'
    s = e.display.shading
    s.light, s.color_type = 'STUDIO', 'MATERIAL'
    s.show_shadows, s.show_cavity = True, True
    s.show_backface_culling = True
    e.display.light_direction = (-0.5, 0.35, 0.75)
    e.view_settings.view_transform = 'Standard'
    e.render.resolution_x, e.render.resolution_y = 900, 900
    cam = bpy.data.objects.new('cámara', bpy.data.cameras.new('cámara'))
    cam.data.clip_end = 2000
    e.collection.objects.link(cam)
    e.camera = cam


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--sale', required=True)
    p.add_argument('--mira')
    p.add_argument('--blend')
    p.add_argument('--solo')
    o = p.parse_args(sys.argv[sys.argv.index('--') + 1 :])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    monumentos = [f() for f in TODOS if not o.solo or f.__name__ in o.solo.split(',')]
    vuelca(o.sale, monumentos)
    if o.mira:
        prepara()
        for m in monumentos:
            for v in VISTAS.get(m.ficha['nombre'], []):
                mira(m, o.mira, *v)
    if o.blend:
        # en el sitio que ocupan en la ciudad, para verlos juntos
        for m in monumentos:
            g = bpy.data.objects.new(m.ficha['nombre'], None)
            g.location = (m.ficha['x'], m.ficha['y'], 0)
            g.rotation_euler.z = m.ficha['giro']
            for x in list(m.col.objects):
                x.parent = g
            m.col.objects.link(g)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o.blend))
    print(f'[hitos] {len(monumentos)} monumentos → {o.sale}')


main()
