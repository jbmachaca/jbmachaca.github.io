/*
 * CONFIGURACIÓN DE LA BARBERÍA
 * Cambia aquí precios, barberos y horarios.
 */
export interface Corte { id: string; nombre: string; lema: string; precio: number; estrellas: number; destacado?: string }
export interface Barbero { id: string; nombre: string }
export interface Horario { abre: number; cierra: number }

export const CONFIG = {
  whatsapp: "51964335238",
  descuentoApp: 0.1, // 10 % por reservar desde la app
  duracionMinutos: 60, // cada cita dura 1 hora
  diasVisibles: 14, // días hacia adelante que se pueden reservar

  cortes: [
    { id: "clasico", nombre: "Clásico", lema: "Limpio y sin complicarte", precio: 20, estrellas: 3 },
    { id: "degradado", nombre: "Degradado", lema: "El que todos piden", precio: 25, estrellas: 4, destacado: "El más vendido" },
    { id: "tendencia", nombre: "Tendencia", lema: "Estilo de otro nivel", precio: 30, estrellas: 5 },
  ] as Corte[],

  // El orden es el de las columnas de la tabla.
  barberos: [
    { id: "b1", nombre: "Gelmuth" },
    { id: "b2", nombre: "Fernando" },
    { id: "b3", nombre: "Jhossep" },
  ] as Barbero[],

  // Horario por día (0 = domingo ... 6 = sábado). "cierra" = hora en que termina la última cita.
  horario: {
    0: { abre: 9, cierra: 15 },
    1: { abre: 9, cierra: 21 },
    2: { abre: 9, cierra: 21 },
    3: { abre: 9, cierra: 21 },
    4: { abre: 9, cierra: 21 },
    5: { abre: 9, cierra: 21 },
    6: { abre: 9, cierra: 21 },
  } as Record<number, Horario | undefined>,

  // Huella (SHA-256) de la clave de barberos. La clave no se guarda en texto.
  // Para cambiarla: calcula el SHA-256 de "mikoala:" + nueva clave y pégalo aquí.
  claveBarberoSha256: "98bdc969d620a06cb7820c684467fd00e4493eb1c1d27ea07216d7e724c1eae8",

  // Solo versión de prueba: marca algunos horarios como ocupados para que se vea un día real. 0 = apagado.
  ocupacionDemo: 0.35,
};
