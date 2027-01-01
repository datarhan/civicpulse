/** El dibujo y el tono de cada servicio en la ciudad. El tono no dice nada del gasto. */
export const SERVICIO = {
  seguridad: { tono: '#4f8cff', trazo: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z' },
  'calles-agua-urbanismo': { tono: '#8b95a5', trazo: 'M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v3' },
  'residuos-limpieza': {
    tono: '#7ac74f',
    trazo: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  },
  parques: {
    tono: '#3fbf6f',
    trazo: 'M12 21v-7M12 3a5 5 0 0 0-4 8 4 4 0 0 0 4 3 4 4 0 0 0 4-3 5 5 0 0 0-4-8z',
  },
  sociales: {
    tono: '#ff6f91',
    trazo: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z',
  },
  empleo: { tono: '#c28b52', trazo: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16' },
  salud: { tono: '#ff5a5a', trazo: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z' },
  educacion: { tono: '#ffb52e', trazo: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v6' },
  cultura: {
    tono: '#b07cff',
    trazo: 'M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14',
  },
  fiestas: {
    tono: '#ff8ad1',
    trazo: 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3',
  },
  deporte: {
    tono: '#ff7a3d',
    trazo:
      'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l4 3-1.5 4.5h-5L8 11zM12 3v5M20.5 10L16 11M17 19l-2.5-3.5M7 19l2.5-3.5M3.5 10L8 11',
  },
  'comercio-turismo': {
    tono: '#ffd23f',
    trazo: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9c1 3 4 3 5 0 1 3 5 3 6 0 1 3 4 3 5 0M10 20v-6h4v6',
  },
  transporte: { tono: '#38c6e8', trazo: 'M5 4h14v13H5zM5 11h14M8 17v3M16 17v3M8 14h.01M16 14h.01' },
  informacion: { tono: '#5fd6c4', trazo: 'M3 9c5-5 13-5 18 0M6 13c3-3 9-3 12 0M9 17c2-2 4-2 6 0' },
  gobierno: { tono: '#9aa8ff', trazo: 'M3 9l9-6 9 6zM5 9v9M10 9v9M14 9v9M19 9v9M3 21h18' },
}

/** Los de los botones. */
export const TRAZO = {
  reproducir: 'M7 4l13 8-13 8z',
  pausa: 'M7 4v16M17 4v16',
  parar: 'M6 6h12v12H6z',
  cerrar: 'M5 5l14 14M19 5L5 19',
  volver: 'M15 5l-7 7 7 7',
  presupuesto: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
  tabla: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14',
  ahora: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2',
  dia: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19',
  tarde: 'M7 16a5 5 0 0 1 10 0M12 4v4M4.5 8.5l2.5 2.5M19.5 8.5L17 11M2 16h20M6 20h12',
  noche: 'M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z',
  relieve: 'M2 19l7-12 4 7 2-3 7 8z',
  inundacion: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 19c3-3 6 3 9 0s6 3 9 0',
  vida: 'M4 13l2-6h12l2 6v5H4zM4 13h16M7 18v2M17 18v2M7.5 15.5h.01M16.5 15.5h.01',
  mandos: 'M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4M14 5v4M6 10v4M12 15v4',
  acerca: 'M12 5v14M5 12h14',
  aleja: 'M5 12h14',
}
