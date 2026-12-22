const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { Op } = require('sequelize');

const CrearModelo = (name) => ({ name, associations: {} });
const Incidencia = CrearModelo('Incidencia');
const IncidenciaEvento = CrearModelo('IncidenciaEvento');
const IncidenciaUsuario = CrearModelo('IncidenciaUsuario');
const EjecucionPrueba = CrearModelo('EjecucionPrueba');
const EjecucionPruebaDetalle = CrearModelo('EjecucionPruebaDetalle');
const EjecucionPruebaPaso = CrearModelo('EjecucionPruebaPaso');
const ComentarioEjecucionDetalle = CrearModelo('ComentarioEjecucionDetalle');
const ComentarioEjecucionImagen = CrearModelo('ComentarioEjecucionImagen');
const ResultadoEjecucion = CrearModelo('ResultadoEjecucion');
const CasoPrueba = CrearModelo('CasoPrueba');
const CasoPruebaPaso = CrearModelo('CasoPruebaPaso');
const Carpeta = CrearModelo('Carpeta');
const Prioridad = CrearModelo('Prioridad');
const Rol = CrearModelo('Rol');
const Empresa = CrearModelo('Empresa');
const UsuarioEmpresa = CrearModelo('UsuarioEmpresa');
const Usuario = CrearModelo('Usuario');

const AliasDetalle = 'Detalle';
const Asociar = (origen, destino, associationType, foreignKey, as) => {
  origen.associations[as] = { source: origen, target: destino, associationType, foreignKey, as };
};
Asociar(Incidencia, EjecucionPruebaDetalle, 'BelongsTo', 'CodigoEjecucionPruebaDetalle', AliasDetalle);
Asociar(Incidencia, Prioridad, 'BelongsTo', 'CodigoPrioridad', 'Prioridad');
Asociar(Incidencia, IncidenciaUsuario, 'HasMany', 'CodigoIncidencia', 'Asignaciones');
Asociar(IncidenciaUsuario, Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioAsignado');
Asociar(IncidenciaUsuario, Usuario, 'BelongsTo', 'CodigoUsuarioAsignador', 'UsuarioAsignador');
Asociar(EjecucionPruebaDetalle, EjecucionPrueba, 'BelongsTo', 'CodigoEjecucionPrueba', 'Ejecucion');
Asociar(EjecucionPruebaDetalle, CasoPrueba, 'BelongsTo', 'CodigoCasoPrueba', 'Caso');
Asociar(CasoPrueba, Carpeta, 'BelongsTo', 'CodigoCarpeta', 'Carpeta');
Asociar(EjecucionPruebaDetalle, ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion', 'Resultado');
Asociar(EjecucionPruebaPaso, ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion', 'ResultadoPaso');
Asociar(EjecucionPruebaDetalle, Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioCua');
Asociar(EjecucionPruebaDetalle, ComentarioEjecucionDetalle, 'HasMany', 'CodigoEjecucionPruebaDetalle', 'Comentarios');
Asociar(ComentarioEjecucionDetalle, Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioComentario');
Asociar(ComentarioEjecucionDetalle, ComentarioEjecucionImagen, 'HasMany', 'CodigoComentario', 'Imagenes');
Asociar(Usuario, Rol, 'BelongsTo', 'CodigoRol', 'Rol');

const Instancia = (registro) => ({
  ...registro,
  get: () => ({ ...registro }),
  async update(datos) {
    Object.assign(registro, datos);
    Object.assign(this, datos);
  },
  async destroy() {
    registro.eliminado = true;
  }
});

let incidencias;
let asignaciones;
let usuarios;
let enEmpresa;
let rolesPorCodigo;
let detalles;
let filtrosListado;
let siguienteIncidencia;
let eventos;
let caso;
let pasosOriginales;
let pasosEjecutados;
let consultasPasos;

const Reiniciar = () => {
  incidencias = [];
  eventos = [];
  caso = { CodigoCasoPrueba: 15, Titulo: 'Caso', Precondiciones: null };
  pasosOriginales = [];
  pasosEjecutados = [];
  consultasPasos = [];
  asignaciones = [];
  siguienteIncidencia = 1;
  filtrosListado = undefined;
  detalles = [{ CodigoEjecucionPruebaDetalle: 10 }];
  rolesPorCodigo = { 1: 'Desarrollador', 2: 'QA', 3: 'Desarrollador' };
  usuarios = [
    { CodigoUsuario: 5, NombreUsuario: 'dev.uno', Rol: { Estatus: 1, NombreRol: 'Desarrollador' } },
    { CodigoUsuario: 6, NombreUsuario: 'qa.uno', Rol: { Estatus: 1, NombreRol: 'QA' } },
    { CodigoUsuario: 7, NombreUsuario: 'dev.otraempresa', Rol: { Estatus: 1, NombreRol: 'Desarrollador' } }
  ];
  enEmpresa = [5, 6];
};

const Transaccion = async (ejecutar) => ejecutar({ id: 'tx' });
Incidencia.sequelize = {
  transaction: Transaccion,
  query: async () => [{ CodigoIncidencia: 1 }]
};
IncidenciaEvento.create = async (datos) => { eventos.push(datos); };

Empresa.findOne = async ({ where }) => where.CodigoEmpresa === 1 ? { CodigoEmpresa: 1 } : null;
Usuario.findOne = async ({ where }) => ({ CodigoUsuario: where.CodigoUsuario });
UsuarioEmpresa.findOne = async () => ({ CodigoUsuarioEmpresa: 1 });
Rol.findOne = async ({ where }) => ({ NombreRol: rolesPorCodigo[where.CodigoRol] });
Prioridad.findOne = async ({ where }) => (where.CodigoPrioridad === 2 ? { CodigoPrioridad: 2 } : null);
ComentarioEjecucionDetalle.findAll = async () => [];
CasoPruebaPaso.findAll = async (opciones) => {
  consultasPasos.push(opciones);
  return pasosOriginales.slice().sort((a, b) => a.Orden - b.Orden || a.CodigoCasoPruebaPaso - b.CodigoCasoPruebaPaso);
};
EjecucionPruebaPaso.findAll = async (opciones) => {
  consultasPasos.push(opciones);
  return pasosEjecutados.slice().sort((a, b) => a.Orden - b.Orden || a.CodigoEjecucionPruebaPaso - b.CodigoEjecucionPruebaPaso);
};
ComentarioEjecucionDetalle.findOne = async ({ where }) =>
  where.CodigoComentario === 20 && where.CodigoEjecucionPruebaDetalle === 10 && where.Estatus === 1
    ? { CodigoComentario: 20 } : null;
ComentarioEjecucionImagen.findOne = async ({ where }) =>
  where.CodigoComentarioImagen === 30 && where.CodigoComentario === 20 && where.Estatus === 1
    ? { RutaImagen: 'empresa-1/comentarios/imagen.png', TipoContenido: 'image/png', NombreOriginal: 'imagen.png' } : null;
EjecucionPrueba.findOne = async ({ where }) =>
  where.CodigoEjecucionPrueba === 100 && where.CodigoEmpresa === 1 ? {} : null;

EjecucionPruebaDetalle.findOne = async ({ where }) =>
  detalles.find((d) => d.CodigoEjecucionPruebaDetalle === where.CodigoEjecucionPruebaDetalle &&
    (where.CodigoEjecucionPrueba === undefined || where.CodigoEjecucionPrueba === 100)) || null;
Usuario.findAll = async ({ where }) => {
  const codigos = where.CodigoUsuario[Op.in];
  return usuarios.filter((u) => codigos.includes(u.CodigoUsuario));
};
UsuarioEmpresa.findAll = async ({ where }) => {
  const codigos = where.CodigoUsuario ? where.CodigoUsuario[Op.in] : enEmpresa;
  return enEmpresa.filter((c) => codigos.includes(c)).map((CodigoUsuario) => ({ CodigoUsuario }));
};

Incidencia.create = async (datos) => {
  const registro = { ...datos, CodigoIncidencia: siguienteIncidencia++, Estado: 1, Estatus: 1 };
  incidencias.push(registro);
  return Instancia(registro);
};
const ArmarIncidencia = (registro) => Instancia({
  ...registro,
  [AliasDetalle]: {
    CodigoEjecucionPruebaDetalle: registro.CodigoEjecucionPruebaDetalle,
    CodigoEjecucionPrueba: 100,
    EnlaceDefecto: null,
    Caso: caso
  },
  Asignaciones: asignaciones
    .filter((a) => a.CodigoIncidencia === registro.CodigoIncidencia && a.Estatus === 1)
});
Incidencia.findOne = async ({ where }) => {
  const registro = incidencias.find((i) => i.CodigoIncidencia === where.CodigoIncidencia);
  if (!registro) return null;
  const instancia = ArmarIncidencia(registro);
  const actualizar = instancia.update;
  instancia.update = async (datos) => {
    Object.assign(registro, datos);
    await actualizar.call(instancia, datos);
  };
  return instancia;
};
Incidencia.findAll = async ({ where }) => {
  filtrosListado = where;
  return [];
};

IncidenciaUsuario.findAll = async ({ where }) =>
  asignaciones
    .filter((a) =>
      (where.CodigoIncidencia === undefined || a.CodigoIncidencia === where.CodigoIncidencia) &&
      (where.Estatus === undefined || a.Estatus === where.Estatus) &&
      (typeof where.CodigoUsuario !== 'object'
        ? a.CodigoUsuario === where.CodigoUsuario
        : where.CodigoUsuario[Op.in].includes(a.CodigoUsuario)))
    .map(Instancia);
IncidenciaUsuario.findOne = async ({ where }) => {
  const registro = asignaciones.find((a) =>
    a.CodigoIncidencia === where.CodigoIncidencia &&
    a.CodigoUsuario === where.CodigoUsuario &&
    a.Estatus === where.Estatus);
  return registro ? Instancia(registro) : null;
};
IncidenciaUsuario.bulkCreate = async (lista) => {
  for (const datos of lista) {
    asignaciones.push({ ...datos, CodigoIncidenciaUsuario: asignaciones.length + 1, Estatus: 1 });
  }
};

const cargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (solicitud === '../Modelos/Relaciones') {
    return {
      Incidencia, IncidenciaEvento, IncidenciaUsuario, EjecucionPrueba, EjecucionPruebaDetalle, EjecucionPruebaPaso,
      ComentarioEjecucionDetalle, ComentarioEjecucionImagen, ResultadoEjecucion,
      CasoPrueba, CasoPruebaPaso, Carpeta, Prioridad, Rol, Empresa, UsuarioEmpresa, Usuario
    };
  }
  if (solicitud === './SubirImagenServicio') {
    return { ObtenerArchivoImagen: (ruta) => ({ ruta }) };
  }
  return cargarOriginal.call(this, solicitud, padre, principal);
};
const Servicio = require('../src/Servicios/IncidenciaServicio');
Module._load = cargarOriginal;

const Admin = { SuperAdmin: 1, CodigoUsuario: 1 };
const Datos = { CodigoEjecucionPruebaDetalle: 10, CodigoPrioridad: 2, Titulo: '  Falla login ' };

test('incluye precondiciones y pasos originales y ejecutados en el detalle autorizado', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia({ ...Datos, CodigoUsuarios: [5] }, 1, Admin);
  caso.Precondiciones = 'Usuario registrado';
  pasosOriginales = [
    { CodigoCasoPruebaPaso: 102, Orden: 2, Accion: 'Confirmar', ResultadoEsperado: null },
    { CodigoCasoPruebaPaso: 101, Orden: 1, Accion: 'Ingresar', ResultadoEsperado: 'Acceso' }
  ];
  pasosEjecutados = [{
    CodigoEjecucionPruebaPaso: 201, CodigoCasoPruebaPaso: 101, Orden: 1,
    CodigoResultadoEjecucion: 3, AccionRealizada: 'Ingresó',
    ResultadoObtenido: 'Error', Comentario: 'No abre',
    ResultadoPaso: { CodigoResultadoEjecucion: 3, Nombre: 'Fallido' }
  }];
  consultasPasos = [];
  const usuario = { CodigoUsuario: 5, CodigoRol: 1, CodigoEmpresa: 1 };
  const resultado = await Servicio.ObtenerIncidenciaPorCodigo(1, 1, usuario);
  assert.equal(resultado.CasoPrueba.Precondiciones, 'Usuario registrado');
  assert.deepEqual(resultado.CasoPrueba.PasosOriginales.map((paso) => paso.CodigoCasoPruebaPaso), [101, 102]);
  assert.deepEqual(resultado.Detalle.PasosEjecucion, [{
    CodigoEjecucionPruebaPaso: 201, CodigoCasoPruebaPaso: 101, Orden: 1,
    CodigoResultadoEjecucion: 3, AccionRealizada: 'Ingresó',
    ResultadoObtenido: 'Error', Comentario: 'No abre',
    Resultado: { CodigoResultadoEjecucion: 3, Nombre: 'Fallido' }
  }]);
  assert.equal(resultado.Titulo, 'Falla login');
  assert.ok(resultado.Evidencias);
  assert.deepEqual(consultasPasos[0].where, { CodigoCasoPrueba: 15 });
  assert.deepEqual(consultasPasos[1].where, { CodigoEjecucionPruebaDetalle: 10, Estatus: 1 });
  assert.deepEqual(consultasPasos[0].order, [['Orden', 'ASC'], ['CodigoCasoPruebaPaso', 'ASC']]);
});

test('devuelve listas vacías y valores nulos sin pasos o resultado, sin abrir acceso a otros desarrolladores', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia({ ...Datos, CodigoUsuarios: [5] }, 1, Admin);
  let resultado = await Servicio.ObtenerIncidenciaPorCodigo(1, 1, Admin);
  assert.equal(resultado.CasoPrueba.Precondiciones, null);
  assert.deepEqual(resultado.CasoPrueba.PasosOriginales, []);
  assert.deepEqual(resultado.Detalle.PasosEjecucion, []);
  pasosEjecutados = [{
    CodigoEjecucionPruebaPaso: 201, CodigoCasoPruebaPaso: 101, Orden: 1,
    CodigoResultadoEjecucion: null, AccionRealizada: null,
    ResultadoObtenido: null, Comentario: null, ResultadoPaso: null
  }];
  resultado = await Servicio.ObtenerIncidenciaPorCodigo(1, 1, Admin);
  assert.equal(resultado.Detalle.PasosEjecucion[0].Resultado, null);
  consultasPasos = [];
  await assert.rejects(
    Servicio.ObtenerIncidenciaPorCodigo(1, 1, { CodigoUsuario: 7, CodigoRol: 1, CodigoEmpresa: 1 }),
    { statusCode: 403 }
  );
  assert.equal(consultasPasos.length, 0);
});

test('obtiene imágenes solo del detalle de una incidencia accesible y asignada', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia({ ...Datos, CodigoUsuarios: [5] }, 1, Admin);
  const desarrollador = { CodigoUsuario: 5, CodigoRol: 1, CodigoEmpresa: 1 };
  const imagen = await Servicio.ObtenerImagenIncidencia(1, 20, 30, 1, desarrollador);
  assert.equal(imagen.TipoContenido, 'image/png');
  assert.equal(imagen.Archivo.ruta, 'empresa-1/comentarios/imagen.png');
  await assert.rejects(Servicio.ObtenerImagenIncidencia(1, 21, 30, 1, desarrollador), { statusCode: 404 });
  await assert.rejects(Servicio.ObtenerImagenIncidencia(1, 20, 31, 1, desarrollador), { statusCode: 404 });
  await assert.rejects(Servicio.ObtenerImagenIncidencia(1, 20, 30, 2, desarrollador), { statusCode: 404 });
  await assert.rejects(Servicio.ObtenerImagenIncidencia(99, 20, 30, 1, Admin), { statusCode: 404 });
  await assert.rejects(
    Servicio.ObtenerImagenIncidencia(1, 20, 30, 1, { CodigoUsuario: 7, CodigoRol: 1, CodigoEmpresa: 1 }),
    { statusCode: 403 }
  );
});

test('crea la incidencia desde una ejecución existente y asigna desarrolladores', async () => {
  Reiniciar();
  const creada = await Servicio.CrearIncidencia({ ...Datos, CodigoUsuarios: [5] }, 1, Admin);
  assert.equal(incidencias[0].Titulo, 'Falla login');
  assert.equal(incidencias[0].CodigoExterno, 'INC-1');
  assert.equal(asignaciones.length, 1);
  assert.equal(asignaciones[0].CodigoUsuarioAsignador, 1);
  assert.equal(creada.NombreEstado, 'Abierta');

  await assert.rejects(
    Servicio.CrearIncidencia({ ...Datos, CodigoEjecucionPruebaDetalle: 99 }, 1, Admin),
    { statusCode: 404 }
  );
  await assert.rejects(
    Servicio.CrearIncidencia({ ...Datos, CodigoPrioridad: 9 }, 1, Admin),
    { statusCode: 400 }
  );
  await assert.rejects(
    Servicio.CrearIncidencia({ ...Datos, Titulo: ' ' }, 1, Admin),
    { statusCode: 400 }
  );
});

test('solo asigna usuarios activos, desarrolladores y de la empresa, sin duplicar', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia(Datos, 1, Admin);

  await assert.rejects(Servicio.AsignarIncidencia(1, { CodigoUsuarios: [6] }, 1, Admin), /rol de desarrollador/);
  await assert.rejects(Servicio.AsignarIncidencia(1, { CodigoUsuarios: [7] }, 1, Admin), /no pertenecen a la empresa/);
  await assert.rejects(Servicio.AsignarIncidencia(1, { CodigoUsuarios: [99] }, 1, Admin), /no existen o no están activos/);
  await assert.rejects(Servicio.AsignarIncidencia(1, { CodigoUsuarios: [] }, 1, Admin), { statusCode: 400 });

  await Servicio.AsignarIncidencia(1, { CodigoUsuarios: [5] }, 1, Admin);
  await assert.rejects(
    Servicio.AsignarIncidencia(1, { CodigoUsuarios: [5] }, 1, Admin),
    { statusCode: 409 }
  );
});

test('retirar una asignación solo cambia Estatus y permite reasignar', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia({ ...Datos, CodigoUsuarios: [5] }, 1, Admin);

  await Servicio.RetirarAsignacion(1, 5, 1, Admin);
  assert.equal(asignaciones.length, 1);
  assert.equal(asignaciones[0].Estatus, 0);
  await assert.rejects(Servicio.RetirarAsignacion(1, 5, 1, Admin), { statusCode: 404 });

  await Servicio.AsignarIncidencia(1, { CodigoUsuarios: [5] }, 1, Admin);
  assert.equal(asignaciones.length, 1);
  assert.equal(asignaciones[0].Estatus, 1);
});

test('valida el estado al cambiarlo', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia(Datos, 1, Admin);

  await assert.rejects(Servicio.CambiarEstadoIncidencia(1, { Estado: 7 }, 1, Admin), { statusCode: 400 });
  await assert.rejects(Servicio.CambiarEstadoIncidencia(1, {}, 1, Admin), { statusCode: 400 });
  const devuelta = await Servicio.CambiarEstadoIncidencia(1, { Estado: 6 }, 1, Admin);
  assert.equal(devuelta.Estado, 6);
  assert.equal(devuelta.NombreEstado, 'Devuelto');
  const actualizada = await Servicio.CambiarEstadoIncidencia(1, { Estado: 3 }, 1, Admin);
  assert.equal(actualizada.Estado, 3);
  assert.equal(actualizada.NombreEstado, 'Resuelta');
  assert.deepEqual(eventos, [
    { CodigoIncidencia: 1, EstadoAnterior: 1, EstadoNuevo: 6, CodigoUsuario: 1 },
    { CodigoIncidencia: 1, EstadoAnterior: 6, EstadoNuevo: 3, CodigoUsuario: 1 },
  ]);
  await Servicio.CambiarEstadoIncidencia(1, { Estado: 3 }, 1, Admin);
  assert.equal(eventos.length, 2);
});

test('no actualiza el estado si falla el registro del evento', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia(Datos, 1, Admin);
  const crearEvento = IncidenciaEvento.create;
  IncidenciaEvento.create = async () => { throw new Error('Error al guardar evento'); };
  try {
    await assert.rejects(Servicio.CambiarEstadoIncidencia(1, { Estado: 2 }, 1, Admin), /Error al guardar evento/);
    assert.equal(incidencias[0].Estado, 1);
  } finally {
    IncidenciaEvento.create = crearEvento;
  }
});

test('un desarrollador solo accede a las incidencias que tiene asignadas', async () => {
  Reiniciar();
  await Servicio.CrearIncidencia(Datos, 1, Admin);
  const Desarrollador = { CodigoUsuario: 5, CodigoRol: 1, CodigoEmpresa: 1 };

  await assert.rejects(Servicio.ObtenerIncidenciaPorCodigo(1, 1, Desarrollador), { statusCode: 403 });
  await assert.rejects(
    Servicio.CambiarEstadoIncidencia(1, { Estado: 2 }, 1, Desarrollador),
    { statusCode: 403 }
  );
  assert.deepEqual(await Servicio.ListadoIncidenciaAsignadas({}, 1, Desarrollador), []);

  await Servicio.AsignarIncidencia(1, { CodigoUsuarios: [5] }, 1, Admin);
  const propia = await Servicio.ObtenerIncidenciaPorCodigo(1, 1, Desarrollador);
  assert.equal(propia.CodigoIncidencia, 1);
  assert.ok(propia.Evidencias);
  const cambiada = await Servicio.CambiarEstadoIncidencia(1, { Estado: 2 }, 1, Desarrollador);
  assert.equal(cambiada.Estado, 2);
});

test('filtra por estado, prioridad y fecha', async () => {
  Reiniciar();
  await Servicio.ListadoIncidencia(
    { Estado: '1,2,6', CodigoPrioridad: '2', FechaDesde: '2026-01-01', FechaHasta: '2026-01-31' }, 1, Admin
  );
  assert.deepEqual(filtrosListado.Estado, { [Op.in]: [1, 2, 6] });
  assert.equal(filtrosListado.CodigoPrioridad, 2);
  assert.ok(filtrosListado.FechaCreacion[Op.gte] instanceof Date);
  assert.equal(filtrosListado.FechaCreacion[Op.lt].toISOString(), '2026-02-01T00:00:00.000Z');

  await assert.rejects(Servicio.ListadoIncidencia({ Estado: '9' }, 1, Admin), { statusCode: 400 });
  await assert.rejects(Servicio.ListadoIncidencia({ FechaDesde: 'x' }, 1, Admin), { statusCode: 400 });
});

test('lista solo desarrolladores de la empresa con los campos que necesita el front', async () => {
  Reiniciar();
  const lista = await Servicio.ListadoDesarrolladores(1, Admin);
  assert.deepEqual(lista.map((u) => u.CodigoUsuario), [5]);
  assert.deepEqual(Object.keys(lista[0]).sort(),
    ['ApellidoCompleto', 'CodigoUsuario', 'NombreCompleto', 'NombreUsuario']);
});
