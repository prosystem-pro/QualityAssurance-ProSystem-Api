const {
  CasoPrueba,
  EjecucionPrueba,
  EjecucionPruebaDetalle,
  ResultadoEjecucion,
  Incidencia,
  Prioridad
} = require('../Modelos/Relaciones');
const { Op } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');
const {
  ValidarAccesoEmpresa,
  ValidarEntero
} = require('./EjecucionPruebaServicio');
const EstadosIncidencia = require('../Utilidades/EstadosIncidencia');

const EstadosEjecucion = {
  1: 'En progreso',
  2: 'Finalizada'
};

const EstadosIncidenciaLista = Object.entries(EstadosIncidencia)
  .map(([Codigo, Nombre]) => ({ Codigo: Number(Codigo), Nombre }));

const ContarPorEstadoEjecucion = (Ejecuciones) => {
  const Conteos = new Map();
  for (const Ejecucion of Ejecuciones) {
    const CodigoEstado = Ejecucion.CodigoEstadoEjecucion;
    Conteos.set(CodigoEstado, (Conteos.get(CodigoEstado) || 0) + 1);
  }
  return Conteos;
};

const NormalizarNombre = (Nombre) => String(Nombre ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toLowerCase();

const NombresSinEjecucion = new Set([
  'no ejecutado',
  'no ejecutada',
  'sin ejecutar',
  'sin ejecucion',
  'pendiente'
]);

const EsResultadoCompletado = (Resultado) =>
  Boolean(Resultado) && !NombresSinEjecucion.has(NormalizarNombre(Resultado.Nombre));

const ObtenerPorcentaje = (Cantidad, Total) =>
  Total === 0 ? 0 : Number(((Cantidad / Total) * 100).toFixed(2));

const ObtenerCategoriasResultado = async () => ResultadoEjecucion.findAll({
  attributes: ['CodigoResultadoEjecucion', 'Nombre', 'Estatus'],
  order: [['CodigoResultadoEjecucion', 'ASC']]
});

const CrearBucketsResultado = (Resultados) => new Map(
  Resultados.map((Resultado) => [Number(Resultado.CodigoResultadoEjecucion), {
    CodigoResultadoEjecucion: Number(Resultado.CodigoResultadoEjecucion),
    Nombre: Resultado.Nombre,
    Estatus: Resultado.Estatus,
    CantidadCasos: 0,
    Porcentaje: 0,
    CasosCompletados: 0
  }])
);

const ObtenerIncidenciasEjecucion = async (CodigosDetalle) => {
  const Incidencias = CodigosDetalle.length === 0 ? [] : await Incidencia.findAll({
    where: {
      CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle },
      Estatus: 1
    },
    attributes: ['CodigoIncidencia', 'Estado']
  });
  const CantidadPorEstado = new Map(EstadosIncidenciaLista.map((Estado) => [Estado.Codigo, 0]));
  for (const IncidenciaActual of Incidencias) {
    CantidadPorEstado.set(
      IncidenciaActual.Estado,
      (CantidadPorEstado.get(IncidenciaActual.Estado) || 0) + 1
    );
  }
  return {
    Autorizado: true,
    Total: Incidencias.length,
    PorEstado: EstadosIncidenciaLista.map((Estado) => ({
      ...Estado,
      Cantidad: CantidadPorEstado.get(Estado.Codigo) || 0
    }))
  };
};

const ObtenerEstadisticasEjecucion = async (
  CodigoSolicitado, CodigoEmpresaSolicitado, DatosUsuario
) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);
  const CodigoEjecucionPrueba = ValidarEntero(CodigoSolicitado, 'Codigo');
  const Ejecucion = await EjecucionPrueba.findOne({
    where: {
      CodigoEjecucionPrueba,
      CodigoEmpresa,
      Estatus: 1
    },
    attributes: ['CodigoEjecucionPrueba', 'CodigoEstadoEjecucion']
  });
  if (!Ejecucion) throw LanzarError('Ejecución de prueba no encontrada.', 404);

  const [Detalles, Resultados] = await Promise.all([
    EjecucionPruebaDetalle.findAll({
      where: { CodigoEjecucionPrueba, Estatus: 1 },
      attributes: [
        'CodigoEjecucionPruebaDetalle',
        'CodigoCasoPrueba',
        'CodigoResultadoEjecucion',
        'FechaEjecucion'
      ],
      order: [['FechaEjecucion', 'DESC'], ['CodigoEjecucionPruebaDetalle', 'DESC']]
    }),
    ObtenerCategoriasResultado()
  ]);

  const PorCaso = new Map();
  for (const Detalle of Detalles) {
    if (!PorCaso.has(Detalle.CodigoCasoPrueba)) PorCaso.set(Detalle.CodigoCasoPrueba, Detalle);
  }
  const DetallesUnicos = [...PorCaso.values()];
  const Buckets = CrearBucketsResultado(Resultados);
  const SinResultado = { CodigoResultadoEjecucion: null, Nombre: 'Sin resultado registrado', CantidadCasos: 0, Porcentaje: 0 };
  let Completados = 0;
  for (const Detalle of DetallesUnicos) {
    if (Detalle.CodigoResultadoEjecucion === null || Detalle.CodigoResultadoEjecucion === undefined) {
      SinResultado.CantidadCasos++;
      continue;
    }
    const Bucket = Buckets.get(Number(Detalle.CodigoResultadoEjecucion));
    if (Bucket) {
      Bucket.CantidadCasos++;
      if (EsResultadoCompletado(Bucket)) {
        Bucket.CasosCompletados++;
        Completados++;
      }
    }
  }
  const TotalCasos = DetallesUnicos.length;
  const Categorias = [...Buckets.values()].map((Bucket) => ({
    ...Bucket,
    Porcentaje: ObtenerPorcentaje(Bucket.CantidadCasos, TotalCasos)
  }));
  SinResultado.Porcentaje = ObtenerPorcentaje(SinResultado.CantidadCasos, TotalCasos);

  const Incidencias = await ObtenerIncidenciasEjecucion(
    Detalles.map((Detalle) => Detalle.CodigoEjecucionPruebaDetalle)
  );
  return {
    CodigoEjecucionPrueba,
    EstadoEjecucion: {
      CodigoEstadoEjecucion: Ejecucion.CodigoEstadoEjecucion,
      Nombre: EstadosEjecucion[Ejecucion.CodigoEstadoEjecucion] ?? null
    },
    TotalCasos,
    CasosCompletados: Completados,
    PorcentajeCompletado: ObtenerPorcentaje(Completados, TotalCasos),
    CriterioCompletado: 'Cuenta casos con resultado registrado, excepto resultados llamados No ejecutado, No ejecutada, Sin ejecutar, Sin ejecución o Pendiente (sin distinguir mayúsculas ni acentos).',
    ResultadosNoCompletados: Resultados
      .filter((Resultado) => !EsResultadoCompletado(Resultado))
      .map((Resultado) => ({
        CodigoResultadoEjecucion: Number(Resultado.CodigoResultadoEjecucion),
        Nombre: Resultado.Nombre
      })),
    Resultados: Categorias,
    SinResultadoRegistrado: SinResultado,
    Incidencias
  };
};

const ObtenerConteoIncidencias = async (CodigosDetalle) => {
  const Incidencias = CodigosDetalle.length === 0 ? [] : await Incidencia.findAll({
    where: { CodigoEjecucionPruebaDetalle: { [Op.in]: CodigosDetalle }, Estatus: 1 },
    attributes: ['CodigoIncidencia', 'Estado', 'CodigoPrioridad']
  });
  const Prioridades = await Prioridad.findAll({
    attributes: ['CodigoPrioridad', 'NombrePrioridad', 'Estatus'],
    order: [['CodigoPrioridad', 'ASC']]
  });
  const PorEstado = new Map(EstadosIncidenciaLista.map((Estado) => [Estado.Codigo, 0]));
  const PorPrioridad = new Map(Prioridades.map((PrioridadActual) => [
    Number(PrioridadActual.CodigoPrioridad),
    { CodigoPrioridad: Number(PrioridadActual.CodigoPrioridad), Nombre: PrioridadActual.NombrePrioridad, Estatus: PrioridadActual.Estatus, Cantidad: 0 }
  ]));
  for (const IncidenciaActual of Incidencias) {
    PorEstado.set(IncidenciaActual.Estado, (PorEstado.get(IncidenciaActual.Estado) || 0) + 1);
    const Bucket = PorPrioridad.get(Number(IncidenciaActual.CodigoPrioridad));
    if (Bucket) Bucket.Cantidad++;
  }
  return {
    Autorizado: true,
    Total: Incidencias.length,
    PorEstado: EstadosIncidenciaLista.map((Estado) => ({
      ...Estado, Cantidad: PorEstado.get(Estado.Codigo) || 0
    })),
    PorPrioridad: [...PorPrioridad.values()]
  };
};

const ObtenerEstadisticasDashboard = async (CodigoEmpresaSolicitado, DatosUsuario) => {
  const CodigoEmpresa = await ValidarAccesoEmpresa(CodigoEmpresaSolicitado, DatosUsuario);

  const [Casos, Ejecuciones, Resultados] = await Promise.all([
    CasoPrueba.findAll({
      where: { CodigoEmpresa, Estatus: 1 },
      attributes: ['CodigoCasoPrueba']
    }),
    EjecucionPrueba.findAll({
      where: { CodigoEmpresa, Estatus: 1 },
      attributes: ['CodigoEjecucionPrueba', 'CodigoEstadoEjecucion']
    }),
    ObtenerCategoriasResultado()
  ]);

  const CodigosEjecucion = Ejecuciones.map((Ejecucion) => Ejecucion.CodigoEjecucionPrueba);
  const Detalles = CodigosEjecucion.length === 0
    ? []
    : await EjecucionPruebaDetalle.findAll({
      where: { CodigoEjecucionPrueba: { [Op.in]: CodigosEjecucion }, Estatus: 1 },
      attributes: ['CodigoEjecucionPruebaDetalle', 'CodigoCasoPrueba', 'CodigoResultadoEjecucion']
    });

  const CasosPorResultado = CrearBucketsResultado(Resultados);
  const SinResultado = { CodigoResultadoEjecucion: null, Nombre: 'Sin resultado registrado', ResultadosRegistrados: 0, CasosDistintos: 0 };
  const CasosPorResultadoRegistrado = new Map();
  const CasosPorResultadoSinRegistro = new Set();
  for (const Detalle of Detalles) {
    if (Detalle.CodigoResultadoEjecucion === null || Detalle.CodigoResultadoEjecucion === undefined) {
      SinResultado.ResultadosRegistrados++;
      CasosPorResultadoSinRegistro.add(Detalle.CodigoCasoPrueba);
      continue;
    }
    const CodigoResultado = Number(Detalle.CodigoResultadoEjecucion);
    const Bucket = CasosPorResultado.get(CodigoResultado);
    if (!Bucket) continue;
    Bucket.CantidadCasos++;
    const Codigos = CasosPorResultadoRegistrado.get(CodigoResultado) || new Set();
    Codigos.add(Detalle.CodigoCasoPrueba);
    CasosPorResultadoRegistrado.set(CodigoResultado, Codigos);
  }
  const EjecucionesPorEstado = ContarPorEstadoEjecucion(Ejecuciones);
  const CasosConResultados = new Set(Detalles
    .filter((Detalle) => Detalle.CodigoResultadoEjecucion !== null && Detalle.CodigoResultadoEjecucion !== undefined)
    .map((Detalle) => Detalle.CodigoCasoPrueba));
  const CodigosDetalle = Detalles.map((Detalle) => Detalle.CodigoEjecucionPruebaDetalle);

  return {
    CodigoEmpresa,
    Casos: {
      Autorizado: true,
      Total: Casos.length
    },
    Ejecuciones: {
      Autorizado: true,
      Total: Ejecuciones.length,
      EnProgreso: EjecucionesPorEstado.get(1) || 0,
      Finalizadas: EjecucionesPorEstado.get(2) || 0,
      OtrosEstados: Array.from(EjecucionesPorEstado.entries())
        .filter(([CodigoEstadoEjecucion]) => !EstadosEjecucion[CodigoEstadoEjecucion])
        .map(([CodigoEstadoEjecucion, Cantidad]) => ({ CodigoEstadoEjecucion, Cantidad }))
    },
    ResultadosEjecucion: {
      Autorizado: true,
      ResultadosRegistrados: Detalles.filter((Detalle) =>
        Detalle.CodigoResultadoEjecucion !== null && Detalle.CodigoResultadoEjecucion !== undefined
      ).length,
      CasosDistintosConResultados: CasosConResultados.size,
      PorResultado: [...CasosPorResultado.values()].map((Bucket) => ({
        CodigoResultadoEjecucion: Bucket.CodigoResultadoEjecucion,
        Nombre: Bucket.Nombre,
        Estatus: Bucket.Estatus,
        ResultadosRegistrados: Bucket.CantidadCasos,
        CasosDistintos: CasosPorResultadoRegistrado.get(Bucket.CodigoResultadoEjecucion)?.size || 0
      })),
      SinResultadoRegistrado: {
        ...SinResultado,
        CasosDistintos: CasosPorResultadoSinRegistro.size
      }
    },
    Incidencias: await ObtenerConteoIncidencias(CodigosDetalle)
  };
};

module.exports = {
  ObtenerEstadisticasEjecucion,
  ObtenerEstadisticasDashboard
};
