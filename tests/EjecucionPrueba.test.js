const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const CrearModelo = (name) => ({ name, associations: {} });
const EjecucionPrueba = CrearModelo('EjecucionPrueba');
const EjecucionPruebaDetalle = CrearModelo('EjecucionPruebaDetalle');
const EjecucionPruebaPaso = CrearModelo('EjecucionPruebaPaso');
const ComentarioEjecucionDetalle = CrearModelo('ComentarioEjecucionDetalle');
const ComentarioEjecucionImagen = CrearModelo('ComentarioEjecucionImagen');
const ResultadoEjecucion = CrearModelo('ResultadoEjecucion');
const CasoPrueba = CrearModelo('CasoPrueba');
const CasoPruebaPaso = CrearModelo('CasoPruebaPaso');
const Carpeta = CrearModelo('Carpeta');
const Empresa = CrearModelo('Empresa');
const UsuarioEmpresa = CrearModelo('UsuarioEmpresa');
const Usuario = CrearModelo('Usuario');
const Incidencia = CrearModelo('Incidencia');
const IncidenciaEvento = CrearModelo('IncidenciaEvento');
const IncidenciaLectura = CrearModelo('IncidenciaLectura');
const IncidenciaUsuario = CrearModelo('IncidenciaUsuario');

const Asociar = (origen, destino, associationType, foreignKey, as) => {
  origen.associations[as] = {
    source: origen,
    target: destino,
    associationType,
    foreignKey,
    as
  };
};

Asociar(EjecucionPrueba, EjecucionPruebaDetalle, 'HasMany',
  'CodigoEjecucionPrueba', 'EjecucionPruebaDetalle_CodigoEjecucionPrueba');
Asociar(EjecucionPruebaDetalle, EjecucionPruebaPaso, 'HasMany',
  'CodigoEjecucionPruebaDetalle', 'EjecucionPruebaPaso_CodigoEjecucionPruebaDetalle');
Asociar(EjecucionPruebaDetalle, ComentarioEjecucionDetalle, 'HasMany',
  'CodigoEjecucionPruebaDetalle', 'ComentarioEjecucionDetalle_CodigoEjecucionPruebaDetalle');
Asociar(ComentarioEjecucionDetalle, ComentarioEjecucionImagen, 'HasMany',
  'CodigoComentario', 'ComentarioEjecucionImagen_CodigoComentario');
Asociar(ComentarioEjecucionDetalle, Usuario, 'BelongsTo',
  'CodigoUsuario', 'Usuario_CodigoUsuario');
Asociar(EjecucionPruebaDetalle, CasoPrueba, 'BelongsTo',
  'CodigoCasoPrueba', 'CasoPrueba_CodigoCasoPrueba');
Asociar(EjecucionPruebaDetalle, ResultadoEjecucion, 'BelongsTo',
  'CodigoResultadoEjecucion', 'ResultadoEjecucion_CodigoResultadoEjecucion');
Asociar(EjecucionPruebaDetalle, Usuario, 'BelongsTo',
  'CodigoUsuario', 'Usuario_CodigoUsuario');
Asociar(EjecucionPruebaPaso, ResultadoEjecucion, 'BelongsTo',
  'CodigoResultadoEjecucion', 'ResultadoEjecucion_CodigoResultadoEjecucion');
Asociar(EjecucionPruebaPaso, CasoPruebaPaso, 'BelongsTo',
  'CodigoCasoPruebaPaso', 'CasoPruebaPaso_CodigoCasoPruebaPaso');
Asociar(CasoPrueba, Carpeta, 'BelongsTo',
  'CodigoCarpeta', 'Carpeta_CodigoCarpeta');
Asociar(EjecucionPrueba, Usuario, 'BelongsTo',
  'CodigoUsuario', 'Usuario_CodigoUsuario');

const ConvertirAInstancia = (registro) => ({
  ...registro,
  get() {
    return { ...registro };
  },
  async update(datos) {
    Object.assign(registro, datos);
    Object.assign(this, datos);
  },
  async destroy() {
    registro.eliminado = true;
  }
});

let datosEjecuciones = [];
let datosDetalles = [];
let datosPasos = [];
let datosComentarios = [];
let siguienteComentario = 1;
let datosImagenes = [];
let archivosSubidos = [];
let archivosEliminados = [];
let fallarCreacionImagen = false;
let resultados = [];
let casos = [];
let pasosOriginales = [];
let siguienteEjecucion = 100;
let siguienteDetalle = 200;
let empresaActiva = true;
let opcionesCatalogo;
let opcionesAsociacionUsuarioEmpresa;
let datosActualizarDetalle;
let datosIncidencias = [];
let eliminaciones = [];

const EjecutarTransaccion = async (ejecutar) =>
  ejecutar({ id: 'transaccion-prueba' });

EjecucionPrueba.sequelize = { transaction: EjecutarTransaccion };
EjecucionPrueba.create = async (datos) => {
  const registro = { ...datos, CodigoEjecucionPrueba: siguienteEjecucion++ };
  datosEjecuciones.push(registro);
  return ConvertirAInstancia(registro);
};
EjecucionPrueba.findOne = async ({ where }) => {
  const registro = datosEjecuciones.find((actual) =>
    actual.CodigoEjecucionPrueba === where.CodigoEjecucionPrueba &&
    actual.CodigoEmpresa === where.CodigoEmpresa
  );
  if (!registro) return null;
  return ConvertirAInstancia({
    ...registro,
    Usuario_CodigoUsuario: { NombreUsuario: 'qa.user' },
    EjecucionPruebaDetalle_CodigoEjecucionPrueba: []
  });
};
EjecucionPrueba.findAll = async ({ where }) =>
  datosEjecuciones.filter((actual) =>
    actual.CodigoEmpresa === where.CodigoEmpresa &&
    (where.Estatus === undefined || [1, 2].includes(actual.Estatus))
  ).map((registro) => ConvertirAInstancia({
    ...registro,
    Usuario_CodigoUsuario: { NombreUsuario: 'qa.user' },
    EjecucionPruebaDetalle_CodigoEjecucionPrueba: []
  }));

EjecucionPruebaDetalle.sequelize = EjecucionPrueba.sequelize;
EjecucionPruebaDetalle.findOne = async ({ where }) => {
  const Registro = datosDetalles.find((actual) =>
    actual.CodigoEjecucionPruebaDetalle === where.CodigoEjecucionPruebaDetalle &&
    (where.CodigoEjecucionPrueba === undefined ||
      actual.CodigoEjecucionPrueba === where.CodigoEjecucionPrueba)
  );
  if (!Registro) return null;
  const Instancia = ConvertirAInstancia(Registro);
  Instancia.destroy = async ({ transaction }) => {
    eliminaciones.push({ tabla: 'detalle', transaction });
    Registro.eliminado = true;
  };
  const Actualizar = Instancia.update;
  Instancia.update = async (Datos) => {
    datosActualizarDetalle = Datos;
    await Actualizar(Datos);
  };
  return Instancia;
};
Incidencia.findAll = async ({ where }) =>
  datosIncidencias
    .filter((incidencia) =>
      incidencia.CodigoEjecucionPruebaDetalle === where.CodigoEjecucionPruebaDetalle)
    .map(({ CodigoIncidencia }) => ({ CodigoIncidencia }));
const RegistrarEliminacion = (Modelo, tabla) => {
  Modelo.destroy = async ({ where, transaction }) => {
    eliminaciones.push({ tabla, where, transaction });
  };
};
RegistrarEliminacion(IncidenciaLectura, 'lectura');
RegistrarEliminacion(IncidenciaEvento, 'evento');
RegistrarEliminacion(IncidenciaUsuario, 'asignacion');
RegistrarEliminacion(Incidencia, 'incidencia');
EjecucionPruebaDetalle.create = async (datos) => {
  const registro = {
    ...datos,
    CodigoEjecucionPruebaDetalle: siguienteDetalle++
  };
  datosDetalles.push(registro);
  return ConvertirAInstancia(registro);
};

EjecucionPruebaPaso.bulkCreate = async (datos) => {
  datosPasos.push(...datos);
  return datos;
};
ComentarioEjecucionDetalle.bulkCreate = async (datos) => {
  datosComentarios.push(...datos.map((dato) => ({
    ...dato,
    CodigoComentario: siguienteComentario++,
    Estatus: 1
  })));
  return datos;
};
ComentarioEjecucionImagen.create = async (datos) => {
  if (fallarCreacionImagen) throw new Error('fallo de base de datos');
  const registro = { ...datos, CodigoComentarioImagen: datosImagenes.length + 1, Estatus: 1 };
  datosImagenes.push(registro);
  return ConvertirAInstancia(registro);
};
ComentarioEjecucionImagen.update = async (datos, { where }) => {
  datosImagenes.filter((i) => i.CodigoComentario === where.CodigoComentario).forEach((i) => Object.assign(i, datos));
};
ComentarioEjecucionDetalle.findOne = async ({ where }) => {
  const registro = datosComentarios.find((actual) =>
    actual.CodigoComentario === where.CodigoComentario &&
    actual.CodigoEjecucionPruebaDetalle === where.CodigoEjecucionPruebaDetalle &&
    actual.Estatus === where.Estatus
  );
  return registro ? ConvertirAInstancia(registro) : null;
};

ResultadoEjecucion.findAll = async (opciones) => {
  opcionesCatalogo = opciones;
  return resultados.filter((resultado) => resultado.Estatus === opciones.where.Estatus);
};
ResultadoEjecucion.findOne = async ({ where }) => {
  const estatusPermitidos = where.Estatus[require('sequelize').Op.in];
  return resultados.find((resultado) =>
    resultado.CodigoResultadoEjecucion === where.CodigoResultadoEjecucion &&
    estatusPermitidos.includes(resultado.Estatus)
  ) || null;
};

Empresa.findOne = async () => empresaActiva ? { CodigoEmpresa: 7 } : null;
Usuario.findOne = async () => ({ CodigoUsuario: 44 });
UsuarioEmpresa.findOne = async (opciones) => {
  opcionesAsociacionUsuarioEmpresa = opciones;
  return { CodigoUsuarioEmpresa: 1 };
};
CasoPrueba.findOne = async ({ where }) =>
  casos.find((caso) =>
    caso.CodigoCasoPrueba === where.CodigoCasoPrueba &&
    caso.CodigoEmpresa === where.CodigoEmpresa
  ) || null;
CasoPruebaPaso.findAll = async ({ where }) =>
  pasosOriginales.filter((paso) =>
    paso.CodigoCasoPrueba === where.CodigoCasoPrueba &&
    where.CodigoCasoPruebaPaso[require('sequelize').Op.in].includes(paso.CodigoCasoPruebaPaso)
  );

const relaciones = {
  EjecucionPrueba,
  EjecucionPruebaDetalle,
  EjecucionPruebaPaso,
  ComentarioEjecucionDetalle,
  ComentarioEjecucionImagen,
  ResultadoEjecucion,
  CasoPrueba,
  CasoPruebaPaso,
  Carpeta,
  Empresa,
  UsuarioEmpresa,
  Usuario,
  Incidencia,
  IncidenciaEvento,
  IncidenciaLectura,
  IncidenciaUsuario
};
const almacenamiento = {
  SubirImagenAlmacenamiento: async (archivo, carpeta) => {
    const ruta = `${carpeta}/archivo-${archivosSubidos.length + 1}.png`;
    archivosSubidos.push(ruta);
    return ruta;
  },
  ObtenerArchivoImagen: (ruta) => ({ ruta }),
  EliminarImagenAlmacenamiento: async (ruta) => { archivosEliminados.push(ruta); }
};
const cargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (padre && padre.filename.endsWith('EjecucionPruebaServicio.js') &&
      solicitud === './SubirImagenServicio') {
    return almacenamiento;
  }
  if (padre && padre.filename.endsWith('EjecucionPruebaServicio.js') &&
      solicitud === '../Modelos/Relaciones') {
    return relaciones;
  }
  return cargarOriginal.call(this, solicitud, padre, principal);
};
const servicio = require('../src/Servicios/EjecucionPruebaServicio');
Module._load = cargarOriginal;

const admin = { SuperAdmin: 1, CodigoUsuario: 44 };
const reiniciarDatos = () => {
  datosEjecuciones = [];
  datosDetalles = [];
  datosPasos = [];
  datosComentarios = [];
  datosImagenes = [];
  archivosSubidos = [];
  archivosEliminados = [];
  fallarCreacionImagen = false;
  siguienteComentario = 1;
  resultados = [
    { CodigoResultadoEjecucion: 1, Nombre: 'PASA', Estatus: 1 },
    { CodigoResultadoEjecucion: 2, Nombre: 'FALLA', Estatus: 1 },
    { CodigoResultadoEjecucion: 3, Nombre: 'INACTIVO', Estatus: 0 }
  ];
  casos = [];
  pasosOriginales = [];
  siguienteEjecucion = 100;
  siguienteDetalle = 200;
  empresaActiva = true;
  opcionesCatalogo = undefined;
  opcionesAsociacionUsuarioEmpresa = undefined;
  datosActualizarDetalle = undefined;
  datosIncidencias = [];
  eliminaciones = [];
};

test('el catálogo devuelve solo resultados activos y valida acceso a empresa', async () => {
  reiniciarDatos();
  const catalogo = await servicio.ListadoResultadoEjecucion(7, admin);
  assert.deepEqual(catalogo.map((resultado) => resultado.Nombre), ['PASA', 'FALLA']);
  assert.equal(opcionesCatalogo.where.Estatus, 1);
  empresaActiva = false;
  await assert.rejects(servicio.ListadoResultadoEjecucion(7, admin), { statusCode: 404 });
});

test('valida la empresa del usuario sin requerir rol en la asociación', async () => {
  reiniciarDatos();
  await servicio.ListadoResultadoEjecucion(7, {
    CodigoUsuario: 44,
    CodigoRol: 2,
    CodigoEmpresa: 7,
    SuperAdmin: null
  });

  assert.equal(opcionesAsociacionUsuarioEmpresa.where.CodigoUsuario, 44);
  assert.equal(opcionesAsociacionUsuarioEmpresa.where.CodigoEmpresa, 7);
  assert.deepEqual(
    opcionesAsociacionUsuarioEmpresa.where.Estatus[require('sequelize').Op.in],
    [1, 2]
  );
  assert.equal('CodigoRol' in opcionesAsociacionUsuarioEmpresa.where, false);
});

test('crea encabezado con empresa y usuario autenticado, no con los valores del cliente', async () => {
  reiniciarDatos();
  const ejecucion = await servicio.CrearEjecucionPrueba({
    CodigoEmpresa: 999,
    CodigoUsuario: 999,
    NombreEjecucionPrueba: 'Release 1.5',
    CodigoEstadoEjecucion: 2,
    CodigoExterno: 'EXTERNO-CLIENTE'
  }, 7, admin);

  assert.equal(ejecucion.CodigoExterno, 'EJP-100');
  assert.equal(ejecucion.CodigoEmpresa, 7);
  assert.equal(ejecucion.CodigoUsuario, 44);
  assert.equal(ejecucion.CodigoEstadoEjecucion, 2);
  assert.equal(ejecucion.FechaEjecucion.fn, 'getdate');
  assert.equal(ejecucion.NombreUsuario, 'qa.user');
  assert.deepEqual(ejecucion.Detalles, []);
});

test('rechaza detalles de casos de otra empresa y resultados fuera del catálogo activo', async () => {
  reiniciarDatos();
  datosEjecuciones = [{
    CodigoEjecucionPrueba: 100,
    CodigoEmpresa: 7,
    CodigoEstadoEjecucion: 1
  }];
  casos = [{
    CodigoCasoPrueba: 10,
    CodigoEmpresa: 8,
    Titulo: 'Caso de otra empresa'
  }];

  await assert.rejects(servicio.CrearEjecucionPruebaDetalle(100, {
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 1
  }, 7, admin), { statusCode: 404 });

  casos = [{ CodigoCasoPrueba: 10, CodigoEmpresa: 7, Titulo: 'Caso válido' }];
  await assert.rejects(servicio.CrearEjecucionPruebaDetalle(100, {
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 3
  }, 7, admin), { statusCode: 400 });
  assert.equal(datosDetalles.length, 0);
});

test('registra resultado del caso y pasos originales sin aceptar un paso de otro caso', async () => {
  reiniciarDatos();
  datosEjecuciones = [{
    CodigoEjecucionPrueba: 100,
    CodigoEmpresa: 7,
    CodigoEstadoEjecucion: 1
  }];
  casos = [{ CodigoCasoPrueba: 10, CodigoEmpresa: 7, Titulo: 'Caso válido' }];
  pasosOriginales = [{
    CodigoCasoPruebaPaso: 30,
    CodigoCasoPrueba: 10,
    Orden: 1
  }];

  const detalle = await servicio.CrearEjecucionPruebaDetalle(100, {
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 1,
    CodigoUsuario: 999,
    Pasos: [{
      CodigoCasoPruebaPaso: 30,
      Orden: 1,
      CodigoResultadoEjecucion: 2
    }]
  }, 7, admin);

  assert.equal(detalle.CodigoUsuario, 44);
  assert.equal(datosPasos[0].CodigoEjecucionPruebaDetalle, detalle.CodigoEjecucionPruebaDetalle);
  assert.equal(datosPasos[0].CodigoResultadoEjecucion, 2);

  await assert.rejects(servicio.CrearEjecucionPruebaDetalle(100, {
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 1,
    Pasos: [{
      CodigoCasoPruebaPaso: 31,
      Orden: 1,
      CodigoResultadoEjecucion: 1
    }]
  }, 7, admin), { statusCode: 400 });
});

test('usa GETDATE de SQL Server al actualizar la fecha del detalle', async () => {
  reiniciarDatos();
  datosEjecuciones = [{
    CodigoEjecucionPrueba: 100,
    CodigoEmpresa: 7,
    CodigoEstadoEjecucion: 1
  }];
  datosDetalles = [{
    CodigoEjecucionPruebaDetalle: 200,
    CodigoEjecucionPrueba: 100,
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 1,
    Estatus: 1
  }];

  await servicio.EditarEjecucionPruebaDetalle(100, 200, {
    CodigoResultadoEjecucion: 2
  }, 7, admin);

  assert.equal(datosActualizarDetalle.CodigoResultadoEjecucion, 2);
  assert.equal(datosActualizarDetalle.FechaUltimaModificacion.fn, 'getdate');
});

test('elimina físicamente incidencias y registros relacionados antes del detalle', async () => {
  reiniciarDatos();
  datosEjecuciones = [{
    CodigoEjecucionPrueba: 100,
    CodigoEmpresa: 7,
    CodigoEstadoEjecucion: 1
  }];
  datosDetalles = [{
    CodigoEjecucionPruebaDetalle: 200,
    CodigoEjecucionPrueba: 100,
    CodigoCasoPrueba: 10,
    Estatus: 1
  }];
  datosIncidencias = [
    { CodigoIncidencia: 31, CodigoEjecucionPruebaDetalle: 200 },
    { CodigoIncidencia: 32, CodigoEjecucionPruebaDetalle: 200 },
    { CodigoIncidencia: 33, CodigoEjecucionPruebaDetalle: 201 }
  ];

  const Eliminado = await servicio.EliminarEjecucionPruebaDetalle(100, 200, 7, admin);

  assert.equal(Eliminado.CodigoEjecucionPruebaDetalle, 200);
  assert.deepEqual(eliminaciones.map(({ tabla }) => tabla), [
    'lectura', 'evento', 'asignacion', 'incidencia', 'detalle'
  ]);
  const CodigoIncidencia = eliminaciones[0].where.CodigoIncidencia;
  assert.deepEqual(CodigoIncidencia[require('sequelize').Op.in], [31, 32]);
  assert.ok(eliminaciones.every(({ transaction }) =>
    transaction === eliminaciones[0].transaction));
  assert.equal(datosDetalles[0].eliminado, true);
});

test('guarda varios comentarios por detalle con su autor y solo el autor puede editarlos', async () => {
  reiniciarDatos();
  datosEjecuciones = [{
    CodigoEjecucionPrueba: 100,
    CodigoEmpresa: 7,
    CodigoEstadoEjecucion: 1
  }];
  datosDetalles = [{
    CodigoEjecucionPruebaDetalle: 200,
    CodigoEjecucionPrueba: 100,
    CodigoCasoPrueba: 10,
    CodigoResultadoEjecucion: 1,
    Estatus: 1
  }];

  await servicio.AgregarComentariosDetalle(100, 200, {
    Comentarios: ['Primero', { Texto: ' Segundo ' }]
  }, 7, admin);
  assert.deepEqual(
    datosComentarios.map((comentario) => [comentario.Texto, comentario.CodigoUsuario]),
    [['Primero', 44], ['Segundo', 44]]
  );

  await assert.rejects(
    servicio.AgregarComentariosDetalle(100, 200, { Comentarios: ['  '] }, 7, admin),
    { message: 'Cada comentario debe tener un texto no vacío.' }
  );
  await assert.rejects(
    servicio.EditarComentarioDetalle(100, 200, 1, { Texto: 'Cambio' }, 7,
      { CodigoUsuario: 99, CodigoEmpresa: 7 }),
    { message: 'Solo el autor puede editar este comentario.' }
  );

  await servicio.EditarComentarioDetalle(100, 200, 1, { Texto: 'Cambio' }, 7, admin);
  assert.equal(datosComentarios[0].Texto, 'Cambio');
  await servicio.EliminarComentarioDetalle(100, 200, 2, 7, admin);
  assert.equal(datosComentarios[1].Estatus, 0);
});

test('adjunta imágenes privadas al comentario, limpia el archivo si falla la base y da de baja al eliminar', async () => {
  reiniciarDatos();
  datosEjecuciones = [{ CodigoEjecucionPrueba: 100, CodigoEmpresa: 7, CodigoEstadoEjecucion: 1 }];
  datosDetalles = [{
    CodigoEjecucionPruebaDetalle: 200, CodigoEjecucionPrueba: 100,
    CodigoCasoPrueba: 10, CodigoResultadoEjecucion: 1, Estatus: 1
  }];
  await servicio.AgregarComentariosDetalle(100, 200, { Texto: 'Con imagen' }, 7, admin);
  const archivo = { buffer: Buffer.from('x'), mimetype: 'image/png', originalname: 'a.png', size: 1 };

  await servicio.SubirImagenComentario(100, 200, 1, archivo, 7, admin);
  assert.equal(datosImagenes[0].RutaImagen, 'empresa-7/comentarios/archivo-1.png');
  assert.equal(datosImagenes[0].CodigoUsuario, 44);
  assert.equal(datosImagenes[0].TipoContenido, 'image/png');

  await assert.rejects(
    servicio.SubirImagenComentario(100, 200, 1, archivo, 7, { CodigoUsuario: 99, CodigoEmpresa: 7 }),
    { message: 'Solo el autor del comentario puede administrar sus imágenes.' }
  );

  fallarCreacionImagen = true;
  await assert.rejects(servicio.SubirImagenComentario(100, 200, 1, archivo, 7, admin));
  assert.deepEqual(archivosEliminados, ['empresa-7/comentarios/archivo-2.png']);
  fallarCreacionImagen = false;

  await servicio.EliminarComentarioDetalle(100, 200, 1, 7, admin);
  assert.equal(datosImagenes[0].Estatus, 0);
});

test('administra el catálogo de resultados con nombre único y sin enviar estatus inválido', async () => {
  reiniciarDatos();
  const findOneOriginal = ResultadoEjecucion.findOne;
  const createOriginal = ResultadoEjecucion.create;
  ResultadoEjecucion.findOne = async ({ where }) => {
    const encontrado = resultados.find((r) =>
      r.CodigoResultadoEjecucion === where.CodigoResultadoEjecucion
    );
    return encontrado ? ConvertirAInstancia(encontrado) : null;
  };
  ResultadoEjecucion.create = async (datos) => {
    if (resultados.some((r) => r.Nombre === datos.Nombre)) {
      const error = new Error('duplicado');
      error.name = 'SequelizeUniqueConstraintError';
      throw error;
    }
    const nuevo = { CodigoResultadoEjecucion: 10, Estatus: 1, ...datos };
    resultados.push(nuevo);
    return ConvertirAInstancia(nuevo);
  };
  try {
    const creado = await servicio.CrearResultadoEjecucion({ Nombre: '  OMITIDO  ' }, 7, admin);
    assert.equal(creado.Nombre, 'OMITIDO');
    await assert.rejects(servicio.CrearResultadoEjecucion({ Nombre: 'PASA' }, 7, admin), { statusCode: 409 });
    await assert.rejects(servicio.CrearResultadoEjecucion({}, 7, admin), { statusCode: 400 });
    await assert.rejects(servicio.EditarResultadoEjecucion(10, { Estatus: 5 }, 7, admin), { statusCode: 400 });
    const editado = await servicio.EditarResultadoEjecucion(10, { Estatus: 0 }, 7, admin);
    assert.equal(editado.Estatus, 0);
    await assert.rejects(servicio.EliminarResultadoEjecucion(999, 7, admin), { statusCode: 404 });
  } finally {
    ResultadoEjecucion.findOne = findOneOriginal;
    ResultadoEjecucion.create = createOriginal;
  }
});

test('agrega en bloque los casos de una carpeta con subcarpetas y casos sueltos, omitiendo repetidos', async () => {
  reiniciarDatos();
  const originales = {
    ejecucionFindOne: EjecucionPrueba.findOne,
    casoFindAll: CasoPrueba.findAll,
    carpetaFindAll: Carpeta.findAll,
    detalleFindAll: EjecucionPruebaDetalle.findAll,
    detalleBulkCreate: EjecucionPruebaDetalle.bulkCreate
  };
  const { Op } = require('sequelize');
  const carpetas = [
    { CodigoCarpeta: 1, CodigoCarpetaPadre: null },
    { CodigoCarpeta: 2, CodigoCarpetaPadre: 1 },
    { CodigoCarpeta: 3, CodigoCarpetaPadre: null }
  ];
  const casosBd = [
    { CodigoCasoPrueba: 10, CodigoCarpeta: 1 },
    { CodigoCasoPrueba: 11, CodigoCarpeta: 2 },
    { CodigoCasoPrueba: 12, CodigoCarpeta: 3 },
    { CodigoCasoPrueba: 13, CodigoCarpeta: 3 }
  ];
  let detallesBd = [{ CodigoEjecucionPrueba: 100, CodigoCasoPrueba: 10, Estatus: 1 }];
  const CarpetaFiltro = (where, campo) => carpetas.filter((c) =>
    where[campo][Op.in].includes(c[campo]));
  Carpeta.findAll = async ({ where }) => where.CodigoCarpeta
    ? CarpetaFiltro(where, 'CodigoCarpeta')
    : CarpetaFiltro(where, 'CodigoCarpetaPadre');
  CasoPrueba.findAll = async ({ where }) => casosBd.filter((c) =>
    where.CodigoCasoPrueba
      ? where.CodigoCasoPrueba[Op.in].includes(c.CodigoCasoPrueba)
      : where.CodigoCarpeta[Op.in].includes(c.CodigoCarpeta));
  EjecucionPrueba.findOne = async () => ({ CodigoEjecucionPrueba: 100, CodigoEstadoEjecucion: 1 });
  EjecucionPruebaDetalle.findAll = async ({ where }) => detallesBd
    .filter((d) => where.CodigoCasoPrueba[Op.in].includes(d.CodigoCasoPrueba))
    .map((d) => ConvertirAInstancia({
      ...d,
      CasoPrueba_CodigoCasoPrueba: { CodigoCasoPrueba: d.CodigoCasoPrueba, Carpeta_CodigoCarpeta: { CodigoCarpeta: 1 } }
    }));
  EjecucionPruebaDetalle.bulkCreate = async (datos) => { detallesBd = [...detallesBd, ...datos.map((d) => ({ ...d, Estatus: 1 }))]; };
  try {
    const respuesta = await servicio.CrearEjecucionPruebaDetalleMultiple(100, {
      CodigosCarpeta: [1],
      CodigosCasoPrueba: [12]
    }, 7, admin);
    assert.equal(respuesta.TotalCreados, 2);
    assert.deepEqual(respuesta.CodigosCasoOmitidos, [10]);
    assert.deepEqual(detallesBd.map((d) => d.CodigoCasoPrueba).sort(), [10, 11, 12]);
    assert.ok(detallesBd.every((d) => d.CodigoUsuario === undefined || d.CodigoUsuario === 44));
    assert.ok(
      detallesBd.filter((d) => d.CodigoCasoPrueba !== 10)
        .every((d) => d.CodigoResultadoEjecucion === null)
    );
    assert.equal(respuesta.Creados[0].CasoPrueba.Carpeta.CodigoCarpeta, 1);
    await assert.rejects(servicio.CrearEjecucionPruebaDetalleMultiple(100, {}, 7, admin), { statusCode: 400 });
    await assert.rejects(servicio.CrearEjecucionPruebaDetalleMultiple(100, {
      CodigosCasoPrueba: [13],
      CodigoResultado: 1
    }, 7, admin), {
      statusCode: 400,
      message: 'El campo CodigoResultado fue renombrado a CodigoResultadoEjecucion.'
    });
    await assert.rejects(servicio.CrearEjecucionPruebaDetalleMultiple(100, {
      CodigosCarpeta: [1, 99],
      CodigoResultadoEjecucion: 1
    }, 7, admin), { statusCode: 404 });
  } finally {
    EjecucionPrueba.findOne = originales.ejecucionFindOne;
    CasoPrueba.findAll = originales.casoFindAll;
    Carpeta.findAll = originales.carpetaFindAll;
    EjecucionPruebaDetalle.findAll = originales.detalleFindAll;
    EjecucionPruebaDetalle.bulkCreate = originales.detalleBulkCreate;
  }
});
