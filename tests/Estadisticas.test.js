const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { Op } = require('sequelize');

const modelos = [
  'CasoPrueba', 'EjecucionPrueba', 'EjecucionPruebaDetalle', 'ResultadoEjecucion',
  'Incidencia', 'Prioridad', 'Recurso', 'Permiso', 'PermisoRolRecurso'
];
const Modelos = Object.fromEntries(modelos.map((nombre) => [nombre, {}]));
const { CasoPrueba, EjecucionPrueba, EjecucionPruebaDetalle, ResultadoEjecucion,
  Incidencia, Prioridad, Recurso, Permiso, PermisoRolRecurso } = Modelos;

const resultados = [
  { CodigoResultadoEjecucion: 1, Nombre: 'Aprobado', Estatus: 1 },
  { CodigoResultadoEjecucion: 2, Nombre: 'No ejecutado', Estatus: 1 },
  { CodigoResultadoEjecucion: 3, Nombre: 'Fallido', Estatus: 1 },
  { CodigoResultadoEjecucion: 4, Nombre: 'Otro resultado', Estatus: 2 }
];
const ejecuciones = [
  { CodigoEjecucionPrueba: 10, CodigoEstadoEjecucion: 1 },
  { CodigoEjecucionPrueba: 11, CodigoEstadoEjecucion: 2 },
  { CodigoEjecucionPrueba: 12, CodigoEstadoEjecucion: 2 }
];
const detalles = [
  { CodigoEjecucionPruebaDetalle: 100, CodigoEjecucionPrueba: 10, CodigoCasoPrueba: 1, CodigoResultadoEjecucion: 1, FechaEjecucion: new Date('2026-02-02') },
  { CodigoEjecucionPruebaDetalle: 101, CodigoEjecucionPrueba: 10, CodigoCasoPrueba: 1, CodigoResultadoEjecucion: 3, FechaEjecucion: new Date('2026-02-01') },
  { CodigoEjecucionPruebaDetalle: 102, CodigoEjecucionPrueba: 10, CodigoCasoPrueba: 2, CodigoResultadoEjecucion: 2, FechaEjecucion: new Date('2026-02-01') },
  { CodigoEjecucionPruebaDetalle: 103, CodigoEjecucionPrueba: 10, CodigoCasoPrueba: 3, CodigoResultadoEjecucion: null, FechaEjecucion: new Date('2026-02-01') },
  { CodigoEjecucionPruebaDetalle: 110, CodigoEjecucionPrueba: 11, CodigoCasoPrueba: 1, CodigoResultadoEjecucion: 1 },
  { CodigoEjecucionPruebaDetalle: 111, CodigoEjecucionPrueba: 12, CodigoCasoPrueba: 1, CodigoResultadoEjecucion: 3 },
  { CodigoEjecucionPruebaDetalle: 112, CodigoEjecucionPrueba: 12, CodigoCasoPrueba: 2, CodigoResultadoEjecucion: null }
];
const incidencias = [
  { CodigoIncidencia: 1, Estado: 1, CodigoPrioridad: 1 },
  { CodigoIncidencia: 2, Estado: 3, CodigoPrioridad: 2 }
];
const prioridades = [
  { CodigoPrioridad: 1, NombrePrioridad: 'Alta', Estatus: 1 },
  { CodigoPrioridad: 2, NombrePrioridad: 'Baja', Estatus: 1 }
];
const PermisosPorRol = {
  1: new Set(['CasosDePrueba:ListadoCasoPrueba', 'EjecucionPrueba:ListadoEjecucionPrueba']),
  2: new Set([
    'CasosDePrueba:ListadoCasoPrueba',
    'EjecucionPrueba:ListadoEjecucionPrueba',
    'Incidencia:ListadoIncidencia'
  ])
};
let queryEjecuciones;
let queryDetalles;
let queryIncidencias;
let codigoEmpresaValido;
let sinDatos;

const Reiniciar = () => {
  codigoEmpresaValido = 7;
  sinDatos = false;
  queryEjecuciones = [];
  queryDetalles = [];
  queryIncidencias = [];
  CasoPrueba.findAll = async (opciones) => {
    assert.equal(opciones.where.CodigoEmpresa, 7);
    assert.equal(opciones.where.Estatus, 1);
    return sinDatos ? [] : [{ CodigoCasoPrueba: 1 }, { CodigoCasoPrueba: 2 }];
  };
  EjecucionPrueba.findOne = async ({ where }) =>
    where.CodigoEjecucionPrueba === 10 && where.CodigoEmpresa === 7 && where.Estatus === 1
      ? { CodigoEjecucionPrueba: 10, CodigoEstadoEjecucion: 1 }
      : null;
  EjecucionPrueba.findAll = async (opciones) => {
    queryEjecuciones.push(opciones);
    assert.equal(opciones.where.CodigoEmpresa, 7);
    assert.equal(opciones.where.Estatus, 1);
    return sinDatos ? [] : ejecuciones;
  };
  EjecucionPruebaDetalle.findAll = async (opciones) => {
    queryDetalles.push(opciones);
    if (sinDatos) return [];
    if (opciones.where.CodigoEjecucionPrueba === 10) {
      return detalles.filter((detalle) => detalle.CodigoEjecucionPrueba === 10)
        .sort((a, b) => b.FechaEjecucion - a.FechaEjecucion ||
          b.CodigoEjecucionPruebaDetalle - a.CodigoEjecucionPruebaDetalle);
    }
    return detalles.filter((detalle) =>
      opciones.where.CodigoEjecucionPrueba[Op.in].includes(detalle.CodigoEjecucionPrueba));
  };
  ResultadoEjecucion.findAll = async () => resultados;
  Incidencia.findAll = async (opciones) => {
    queryIncidencias.push(opciones);
    return sinDatos ? [] : incidencias;
  };
  Prioridad.findAll = async () => prioridades;
  Recurso.findOne = async ({ where }) => ({ CodigoRecurso: where.NombreRecurso });
  Permiso.findOne = async ({ where }) => ({ CodigoPermiso: where.NombrePermiso });
  PermisoRolRecurso.findOne = async ({ where }) => (
    PermisosPorRol[where.CodigoRol]?.has(`${where.CodigoRecurso}:${where.CodigoPermiso}`)
      ? { CodigoRol: where.CodigoRol }
      : null
  );
};

const CargarOriginal = Module._load;
Module._load = function (solicitud, padre, principal) {
  if (solicitud === '../Modelos/Relaciones') return Modelos;
  if (solicitud === './EjecucionPruebaServicio') {
    return {
      ValidarAccesoEmpresa: async (codigo, usuario) => {
        const valor = Number(codigo);
        if (valor !== usuario.CodigoEmpresa) throw Object.assign(new Error('Sin acceso'), { statusCode: 403 });
        return valor;
      },
      ValidarEntero: (valor, nombre) => {
        const codigo = Number(valor);
        if (!Number.isInteger(codigo) || codigo <= 0) throw Object.assign(new Error(`${nombre} inválido`), { statusCode: 400 });
        return codigo;
      }
    };
  }
  return CargarOriginal.call(this, solicitud, padre, principal);
};
const Servicio = require('../src/Servicios/EstadisticasServicio');
Module._load = CargarOriginal;

test('estadísticas de ejecución deduplican casos, separan resultado ausente y explican porcentaje', async () => {
  Reiniciar();
  const usuario = { CodigoUsuario: 1, CodigoRol: 1, CodigoEmpresa: 7 };
  const resultado = await Servicio.ObtenerEstadisticasEjecucion(10, 7, usuario);
  assert.equal(resultado.TotalCasos, 3);
  assert.equal(resultado.CasosCompletados, 1);
  assert.equal(resultado.PorcentajeCompletado, 33.33);
  assert.equal(resultado.Resultados.find((r) => r.CodigoResultadoEjecucion === 1).CantidadCasos, 1);
  assert.equal(resultado.Resultados.find((r) => r.CodigoResultadoEjecucion === 3).CantidadCasos, 0);
  assert.equal(resultado.SinResultadoRegistrado.CantidadCasos, 1);
  assert.equal(resultado.Incidencias.Autorizado, true);
  assert.equal(resultado.Incidencias.Total, 2);
  assert.deepEqual(queryDetalles[0].where, { CodigoEjecucionPrueba: 10, Estatus: 1 });
});

test('estadísticas por ejecución incluyen incidencias sin permiso del módulo', async () => {
  Reiniciar();
  Recurso.findOne = async () => { throw new Error('No debe consultar permisos de incidencias'); };
  const resultado = await Servicio.ObtenerEstadisticasEjecucion(
    10, 7, { CodigoUsuario: 1, CodigoRol: 9, CodigoEmpresa: 7 }
  );
  assert.deepEqual(resultado.Incidencias, {
    Autorizado: true,
    Total: 2,
    PorEstado: [
      { Codigo: 1, Nombre: 'Abierta', Cantidad: 1 },
      { Codigo: 2, Nombre: 'En análisis', Cantidad: 0 },
      { Codigo: 3, Nombre: 'Resuelta', Cantidad: 1 },
      { Codigo: 4, Nombre: 'Cerrada', Cantidad: 0 },
      { Codigo: 5, Nombre: 'Reabierta', Cantidad: 0 },
      { Codigo: 6, Nombre: 'Devuelto', Cantidad: 0 }
    ]
  });
  assert.equal(queryIncidencias[0].where.Estatus, 1);
  assert.deepEqual(queryIncidencias[0].attributes, ['CodigoIncidencia', 'Estado']);
  assert.deepEqual(
    queryIncidencias[0].where.CodigoEjecucionPruebaDetalle[Op.in].slice().sort((a, b) => a - b),
    [100, 101, 102, 103]
  );
});

test('dashboard mantiene aislamiento por empresa y distingue resultados registrados de casos únicos', async () => {
  Reiniciar();
  const usuario = { CodigoUsuario: 1, CodigoRol: 2, CodigoEmpresa: 7 };
  const resultado = await Servicio.ObtenerEstadisticasDashboard(7, usuario);
  assert.equal(resultado.Casos.Total, 2);
  assert.equal(resultado.Ejecuciones.Total, 3);
  assert.equal(resultado.Ejecuciones.EnProgreso, 1);
  assert.equal(resultado.Ejecuciones.Finalizadas, 2);
  assert.equal(resultado.ResultadosEjecucion.ResultadosRegistrados, 5);
  assert.equal(resultado.ResultadosEjecucion.CasosDistintosConResultados, 2);
  const aprobado = resultado.ResultadosEjecucion.PorResultado.find((r) => r.CodigoResultadoEjecucion === 1);
  assert.equal(aprobado.ResultadosRegistrados, 2);
  assert.equal(aprobado.CasosDistintos, 1);
  assert.equal(resultado.ResultadosEjecucion.SinResultadoRegistrado.ResultadosRegistrados, 2);
  assert.equal(resultado.Incidencias.Total, 2);
  assert.ok(queryEjecuciones.every((query) => query.where.CodigoEmpresa === 7));
});

test('dashboard calcula todas las secciones sin permisos de otros módulos', async () => {
  Reiniciar();
  Recurso.findOne = async () => { throw new Error('Dashboard no debe consultar permisos de otros módulos'); };
  const resultado = await Servicio.ObtenerEstadisticasDashboard(
    7, { CodigoUsuario: 1, CodigoRol: 9, CodigoEmpresa: 7 }
  );
  assert.ok(['Casos', 'Ejecuciones', 'ResultadosEjecucion', 'Incidencias']
    .every((seccion) => resultado[seccion].Autorizado === true));
  assert.equal(resultado.Casos.Total, 2);
  assert.equal(resultado.Ejecuciones.Total, 3);
  assert.equal(resultado.ResultadosEjecucion.ResultadosRegistrados, 5);
  assert.equal(resultado.ResultadosEjecucion.CasosDistintosConResultados, 2);
  assert.equal(resultado.ResultadosEjecucion.SinResultadoRegistrado.ResultadosRegistrados, 2);
  assert.equal(resultado.Incidencias.Total, 2);
  assert.equal(resultado.Incidencias.PorEstado.find((estado) => estado.Codigo === 3).Cantidad, 1);
  assert.equal(resultado.Incidencias.PorPrioridad.find((prioridad) => prioridad.CodigoPrioridad === 1).Cantidad, 1);
  assert.equal(queryDetalles[0].where.Estatus, 1);
  assert.deepEqual(queryDetalles[0].where.CodigoEjecucionPrueba[Op.in], [10, 11, 12]);
  assert.equal(queryIncidencias[0].where.Estatus, 1);
  assert.deepEqual(queryIncidencias[0].where.CodigoEjecucionPruebaDetalle[Op.in], [100, 101, 102, 103, 110, 111, 112]);
});

test('dashboard propaga errores de consulta en vez de devolver ceros', async () => {
  Reiniciar();
  Incidencia.findAll = async () => { throw new Error('Error de base de datos'); };
  await assert.rejects(Servicio.ObtenerEstadisticasDashboard(
    7, { CodigoUsuario: 1, CodigoRol: 9, CodigoEmpresa: 7 }
  ), /Error de base de datos/);
});

test('estadísticas de ejecución propagan errores al consultar incidencias', async () => {
  Reiniciar();
  Incidencia.findAll = async () => { throw new Error('Error de base de datos'); };
  await assert.rejects(Servicio.ObtenerEstadisticasEjecucion(
    10, 7, { CodigoUsuario: 1, CodigoRol: 9, CodigoEmpresa: 7 }
  ), /Error de base de datos/);
});

test('ejecución no encontrada o empresa ajena no se representa como estadísticas en cero', async () => {
  Reiniciar();
  await assert.rejects(Servicio.ObtenerEstadisticasEjecucion(999, 7, {
    CodigoUsuario: 1, CodigoRol: 1, CodigoEmpresa: 7
  }), { statusCode: 404 });
  await assert.rejects(Servicio.ObtenerEstadisticasEjecucion(10, 8, {
    CodigoUsuario: 1, CodigoRol: 1, CodigoEmpresa: 7
  }), { statusCode: 403 });
  await assert.rejects(Servicio.ObtenerEstadisticasDashboard(8, {
    CodigoUsuario: 1, CodigoRol: 1, CodigoEmpresa: 7
  }), { statusCode: 403 });
});

test('estadísticas autorizadas sin datos devuelven ceros y porcentajes definidos', async () => {
  Reiniciar();
  sinDatos = true;
  const usuario = { CodigoUsuario: 1, CodigoRol: 2, CodigoEmpresa: 7 };
  const ejecucion = await Servicio.ObtenerEstadisticasEjecucion(10, 7, usuario);
  assert.equal(ejecucion.TotalCasos, 0);
  assert.equal(ejecucion.CasosCompletados, 0);
  assert.equal(ejecucion.PorcentajeCompletado, 0);
  assert.equal(ejecucion.SinResultadoRegistrado.Porcentaje, 0);
  assert.ok(ejecucion.Resultados.every((resultado) => resultado.CantidadCasos === 0));
  assert.equal(ejecucion.Incidencias.Autorizado, true);
  assert.equal(ejecucion.Incidencias.Total, 0);
  assert.ok(ejecucion.Incidencias.PorEstado.every((estado) => estado.Cantidad === 0));
  assert.equal(queryIncidencias.length, 0);

  const dashboard = await Servicio.ObtenerEstadisticasDashboard(7, usuario);
  assert.equal(dashboard.Casos.Total, 0);
  assert.equal(dashboard.Ejecuciones.Total, 0);
  assert.equal(dashboard.ResultadosEjecucion.ResultadosRegistrados, 0);
  assert.equal(dashboard.Incidencias.Total, 0);
});
