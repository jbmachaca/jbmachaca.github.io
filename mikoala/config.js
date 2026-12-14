/*
 * CONFIGURACIÓN DE LA BARBERÍA
 * Cambia aquí precios, barberos y horarios. No hace falta tocar app.js.
 */
window.MIKOALA = {
  whatsapp: "51964335238",
  descuentoApp: 0.10,           // 10 % por reservar desde la app
  duracionMinutos: 60,          // cada cita dura 1 hora
  diasVisibles: 14,             // cuántos días hacia adelante se pueden reservar

  cortes: [
    { id: "clasico",   nombre: "Clásico",   lema: "Limpio y sin complicarte", precio: 20, estrellas: 3 },
    { id: "degradado", nombre: "Degradado", lema: "El que todos piden",       precio: 25, estrellas: 4, destacado: "El más vendido" },
    { id: "tendencia", nombre: "Tendencia", lema: "Estilo de otro nivel",     precio: 30, estrellas: 5 }
  ],

  // Nombres provisionales: cámbialos por los de tus barberos.
  barberos: [
    { id: "b1", nombre: "Barbero 1" },
    { id: "b2", nombre: "Barbero 2" },
    { id: "b3", nombre: "Barbero 3" }
  ],

  // Horario de atención por día (0 = domingo ... 6 = sábado).
  // "abre" es la primera cita y "cierra" la hora en que termina la última.
  horario: {
    0: { abre: 9, cierra: 15 },   // domingo
    1: { abre: 9, cierra: 21 },
    2: { abre: 9, cierra: 21 },
    3: { abre: 9, cierra: 21 },
    4: { abre: 9, cierra: 21 },
    5: { abre: 9, cierra: 21 },
    6: { abre: 9, cierra: 21 }    // sábado
  },

  // Solo para la versión de prueba: llena algunos horarios como "ocupados"
  // para que se vea cómo luce un día con clientes. Pon 0 para desactivarlo.
  ocupacionDemo: 0.35
};
