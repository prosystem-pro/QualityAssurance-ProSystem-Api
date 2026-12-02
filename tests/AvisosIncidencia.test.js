const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { Op } = require('sequelize');

const Incidencia = {};
const IncidenciaEvento = {};
const IncidenciaLectura = {};
const EjecucionPrueba = {};
const EjecucionPruebaDetalle = {};
let eventos;
let lecturas;
let incidencias;
let empresa;

const Reiniciar = () => {
  empresa = 1;
  incidencias = [
    { CodigoIncidencia: 25, CodigoEjecucionPruebaDetalle: 10, CodigoExterno: 'INC-25', Titulo: 'Error', Estado: 3 },
    { CodigoIncidencia: 26, CodigoEjecucionPruebaDetalle: 10, CodigoExterno: 'INC-26', Titulo: 'Otro', Estado: 1 }
  ];
  eventos = [{ CodigoEvento: 123, CodigoIncidencia: 25 }];
  lecturas = [];
};
Incidencia.sequelize = { transaction: (callback) => callback({}) };
EjecucionPrueba.findOne = async ({ where }) =>
  where.CodigoEjecucionPrueba === 1 && where.CodigoEmpresa === empresa ? {} : null;
EjecucionPruebaDetalle.findAll = async () => [{ CodigoEjecucionPruebaDetalle: 10 }];
Incidencia.findAll = async () => incidencias;
Incidencia.findOne = async ({ where }) => incidencias.find((i) =>
  i.CodigoIncidencia === where.CodigoIncidencia &&
  where.CodigoEjecucionPruebaDetalle[Op.in].includes(i.CodigoEjecucionPruebaDetalle)
) || null;
IncidenciaEvento.findAll = async () => Object.values(eventos.reduce((acc, evento) => {
  acc[evento.CodigoIncidencia] = {
    CodigoIncidencia: evento.CodigoIncidencia,
    UltimoEvento: Math.max(acc[evento.CodigoIncidencia]?.UltimoEvento || 0, evento.CodigoEvento)
  };
  return acc;
}, {}));
IncidenciaEvento.findOne = async ({ where }) => eventos.find((evento) =>
  evento.CodigoIncidencia === where.CodigoIncidencia && evento.CodigoEvento === where.CodigoEvento
) || null;
IncidenciaLectura.findAll = async ({ where }) =>
  lecturas.filter((lectura) => lectura.CodigoUsuario === where.CodigoUsuario);
IncidenciaLectura.findOne = async ({ where }) => {
  const lectura = lecturas.find((l) =>
    l.CodigoUsuario === where.CodigoUsuario && l.CodigoIncidencia === where.CodigoIncidencia);
  return lectura && { ...lectura, update: async (datos) => Object.assign(lectura, datos) };
};
IncidenciaLectura.create = async (datos) => { lecturas.push(datos); };

const CargarOriginal = Module._load;
Module._load = function (solicitud, padre, principal) {
  if (solicitud === '../Modelos/Relaciones') {
    return { Incidencia, IncidenciaEvento, IncidenciaLectura, EjecucionPrueba, EjecucionPruebaDetalle };
  }
  if (solicitud === './EjecucionPruebaServicio') {
    return {
      ValidarAccesoEmpresa: async (codigo, usuario) => {
        if (codigo !== usuario.CodigoEmpresa) throw Object.assign(new Error('Sin acceso'), { statusCode: 403 });
        return codigo;
      },
      ValidarEntero: (valor) => {
        const numero = Number(valor);
        if (!Number.isInteger(numero) || numero < 1) throw Object.assign(new Error('Inválido'), { statusCode: 400 });
        return numero;
      },
      ObtenerCodigoUsuarioAutenticado: (usuario) => usuario.CodigoUsuario
    };
  }
  if (solicitud === './BloquearIncidencia') return async () => {};
  return CargarOriginal.call(this, solicitud, padre, principal);
};
const Servicio = require('../src/Servicios/AvisosIncidenciaServicio');
Module._load = CargarOriginal;
const Usuario = { CodigoUsuario: 1, CodigoEmpresa: 1 };
const OtroUsuario = { CodigoUsuario: 2, CodigoEmpresa: 1 };

test('agrupa incidencias y conserva avisos por usuario y por evento', async () => {
  Reiniciar();
  const listado = () => Servicio.ListadoIncidenciasEjecucion(1, 1, Usuario);
  assert.equal((await listado())[0].Incidencias[0].UltimoEventoPendiente, 123);
  assert.equal((await listado())[0].Incidencias[1].TieneCambiosPendientes, false);
  await Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: 123 }, 1, Usuario);
  assert.equal((await listado())[0].Incidencias[0].TieneCambiosPendientes, false);
  assert.equal((await Servicio.ListadoIncidenciasEjecucion(1, 1, OtroUsuario))[0].Incidencias[0].TieneCambiosPendientes, true);
  eventos.push({ CodigoEvento: 124, CodigoIncidencia: 25 });
  assert.equal((await listado())[0].Incidencias[0].UltimoEventoPendiente, 124);
  await Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: 123 }, 1, Usuario);
  assert.equal((await listado())[0].Incidencias[0].UltimoEventoPendiente, 124);
  await Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: 124 }, 1, Usuario);
  await Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: 123 }, 1, Usuario);
  assert.equal(lecturas[0].UltimoEventoLeido, 124);
});

test('rechaza empresa, ejecución, incidencia o evento ajenos', async () => {
  Reiniciar();
  await assert.rejects(Servicio.ListadoIncidenciasEjecucion(1, 2, Usuario), { statusCode: 403 });
  await assert.rejects(Servicio.ListadoIncidenciasEjecucion(2, 1, Usuario), { statusCode: 404 });
  await assert.rejects(Servicio.MarcarIncidenciaLeida(1, 99, { HastaEvento: 123 }, 1, Usuario), { statusCode: 404 });
  await assert.rejects(Servicio.MarcarIncidenciaLeida(1, 26, { HastaEvento: 123 }, 1, Usuario), { statusCode: 400 });
  await assert.rejects(Servicio.MarcarIncidenciaLeida(1, 25, {}, 1, Usuario), { statusCode: 400 });
  await assert.rejects(Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: true }, 1, Usuario), { statusCode: 400 });
  await assert.rejects(Servicio.MarcarIncidenciaLeida(1, 25, { HastaEvento: 2147483648 }, 1, Usuario), { statusCode: 400 });
  incidencias = [];
  assert.deepEqual(await Servicio.ListadoIncidenciasEjecucion(1, 1, Usuario), []);
});

test('muestra el estado actualizado si el evento aparece durante la consulta', async () => {
  Reiniciar();
  incidencias[0].Estado = 2;
  const consultar = IncidenciaEvento.findAll;
  IncidenciaEvento.findAll = async () => {
    incidencias[0] = { ...incidencias[0], Estado: 3 };
    return consultar();
  };
  try {
    const resultado = await Servicio.ListadoIncidenciasEjecucion(1, 1, Usuario);
    assert.equal(resultado[0].Incidencias[0].Estado, 3);
    assert.equal(resultado[0].Incidencias[0].UltimoEventoPendiente, 123);
  } finally {
    IncidenciaEvento.findAll = consultar;
  }
});
