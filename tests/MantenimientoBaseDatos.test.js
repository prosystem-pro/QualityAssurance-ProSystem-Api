const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const Consultas = [];
let RespuestasConsulta;
let Confirmada;
let Revertida;
let FallarConsulta;
let ModoReplica;
let SuperAdmins;
let ReferenciasReplica;
let FallarEliminacionFirebase;
const RutasFirebase = new Set();
const ImagenesFirebase = {
  ListarImagenesAplicacionAlmacenamiento: async () => [...RutasFirebase],
  EliminarImagenesAplicacionAlmacenamiento: async (Rutas) => {
    if (FallarEliminacionFirebase) throw new Error('Error Firebase simulado');
    let Eliminadas = 0;
    for (const Ruta of new Set(Rutas)) {
      if (RutasFirebase.delete(Ruta)) Eliminadas += 1;
    }
    return Eliminadas;
  }
};

const TablasReplicaPrueba = [
  ['Ad', 'Empresa'], ['Ad', 'Pagos'], ['Ad', 'UsuarioEmpresa'],
  ['Ad', 'PermisoRolRecurso'], ['Ad', 'Permiso'], ['Ad', 'Recurso'],
  ['Ad', 'Rol'], ['Ad', 'TipoEmpresa'], ['Ad', 'Usuario'],
  ['Qa', 'Carpeta'], ['Qa', 'CasoPrueba'], ['Qa', 'CasoPruebaPaso'],
  ['Qa', 'EjecucionPrueba'], ['Qa', 'EjecucionPruebaDetalle'],
  ['Qa', 'EjecucionPruebaPaso'], ['Qa', 'ComentarioEjecucionDetalle'],
  ['Qa', 'ComentarioEjecucionImagen'], ['Qa', 'Incidencia'],
  ['Qa', 'IncidenciaEvento'], ['Qa', 'IncidenciaLectura'], ['Qa', 'IncidenciaUsuario'],
  ['Qa', 'EstadoCaso'], ['Qa', 'Prioridad'], ['Qa', 'ResultadoEjecucion'], ['Qa', 'TipoPrueba']
].map(([Esquema, Tabla]) => ({ Esquema, Tabla }));

const Transaccion = {
  finished: undefined,
  commit: async function () { Confirmada = true; this.finished = 'commit'; },
  rollback: async function () { Revertida = true; this.finished = 'rollback'; }
};
const BaseDatos = {
  transaction: async () => Transaccion,
  query: async (Consulta) => {
    Consultas.push(Consulta);
    if (FallarConsulta && Consulta.includes(FallarConsulta)) {
      throw new Error('Error SQL simulado');
    }
    if (Consulta.includes('sp_getapplock')) return [{ ResultadoBloqueo: 0 }];
    if (Consulta.includes('SELECT CodigoUsuario') && Consulta.includes('[Ad].[Usuario]')) {
      return SuperAdmins;
    }
    if (Consulta.includes('sys.foreign_key_columns')) return ReferenciasReplica;
    if (Consulta.includes('FROM sys.schemas')) return [{ Nombre: 'Ad' }, { Nombre: 'Qa' }];
    if (Consulta.includes('esquemaReferenciado.name IN')) return RespuestasConsulta.Referencias;
    if (Consulta.includes('FROM sys.identity_columns')) {
      return ModoReplica
        ? [{ Esquema: 'Ad', Tabla: 'Usuario' }, { Esquema: 'Qa', Tabla: 'CasoPrueba' }]
        : RespuestasConsulta.Identidades;
    }
    if (Consulta.includes('UNION ALL')) {
      return ModoReplica
        ? [
          { Esquema: 'Qa', Tabla: 'CasoPrueba', Restriccion: 'FK_Caso_Empresa', Deshabilitada: 0, NoConfiable: 0 },
          { Esquema: 'Qa', Tabla: 'EjecucionPrueba', Restriccion: 'CK_Ejecucion', Deshabilitada: 1, NoConfiable: 1 }
        ]
        : RespuestasConsulta.Restricciones;
    }
    if (Consulta.includes('FROM sys.foreign_keys fk')) return RespuestasConsulta.ClavesForaneas;
    if (Consulta.includes('FROM sys.tables t')) {
      return ModoReplica ? TablasReplicaPrueba : RespuestasConsulta.Tablas;
    }
    return [];
  }
};

const RespuestaPredeterminada = () => ({
  Referencias: [],
  Tablas: [{ Esquema: 'Qa', Tabla: 'Caso]Paso' }, { Esquema: 'Ad', Tabla: 'Usuario' }],
  Restricciones: [
    { Esquema: 'Qa', Tabla: 'Caso]Paso', Restriccion: 'FK_Caso]Paso', Deshabilitada: 0, NoConfiable: 0 },
    { Esquema: 'Ad', Tabla: 'Usuario', Restriccion: 'CK_Usuario', Deshabilitada: 0, NoConfiable: 1 },
    { Esquema: 'Ad', Tabla: 'Usuario', Restriccion: 'FK_Deshabilitada', Deshabilitada: 1, NoConfiable: 1 }
  ],
  Identidades: [{ Esquema: 'Ad', Tabla: 'Usuario' }],
  ClavesForaneas: [{ Esquema: 'Qa', Tabla: 'Caso]Paso', Restriccion: 'FK_Caso]Paso' }]
});

const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../BaseDatos/ConexionBaseDatos') return BaseDatos;
  if (Solicitud === './SubirImagenServicio') return ImagenesFirebase;
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const Servicio = require('../src/Servicios/MantenimientoBaseDatosServicio');
Module._load = CargarOriginal;

const Reiniciar = () => {
  process.env.ESQUEMAS_TABLAS = 'Ad,Qa';
  Consultas.length = 0;
  RespuestasConsulta = RespuestaPredeterminada();
  Confirmada = false;
  Revertida = false;
  FallarConsulta = null;
  ModoReplica = false;
  SuperAdmins = [{ CodigoUsuario: 1 }];
  FallarEliminacionFirebase = false;
  RutasFirebase.clear();
  ReferenciasReplica = [
    {
      Restriccion: 'FK_Usuario_Rol',
      EsquemaPadre: 'Ad', TablaPadre: 'Usuario', ColumnaPadre: 'CodigoRol',
      AdmiteNulo: true, EsquemaReferenciado: 'Ad', TablaReferenciada: 'Rol'
    },
    {
      Restriccion: 'FK_UsuarioEmpresa_Usuario',
      EsquemaPadre: 'Ad', TablaPadre: 'UsuarioEmpresa', ColumnaPadre: 'CodigoUsuario',
      AdmiteNulo: false, EsquemaReferenciado: 'Ad', TablaReferenciada: 'Usuario'
    }
  ];
  Transaccion.finished = undefined;
};

test('limpia registros en los esquemas configurados y restaura el estado de restricciones', async () => {
  Reiniciar();
  const Resultado = await Servicio.LimpiarSoloRegistrosTotal(
    'LIMPIAR_REGISTROS'
  );
  assert.deepEqual(Resultado, {
    Esquemas: ['Ad', 'Qa'],
    TablasVaciadas: 2,
    IdentidadesReiniciadas: 1,
    ImagenesFirebaseEliminadas: 0
  });

  assert.ok(Consultas.some((Consulta) => Consulta.includes('DELETE FROM [Qa].[Caso]]Paso]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DELETE FROM [Ad].[Usuario]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DBCC CHECKIDENT')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('WITH CHECK CHECK CONSTRAINT [FK_Caso]]Paso]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('CHECK CONSTRAINT [CK_Usuario]')));
  assert.equal(Consultas.some((Consulta) => Consulta.includes('CHECK CONSTRAINT [FK_Deshabilitada]')), false);
  assert.equal(Confirmada, true);
  assert.equal(Revertida, false);
});

test('elimina imágenes Firebase de la aplicación al limpiar todos los registros', async () => {
  Reiniciar();
  RutasFirebase.add('imagenes/logo.jpg');
  RutasFirebase.add('empresa-7/comentarios/imagen.png');
  const Resultado = await Servicio.LimpiarSoloRegistrosTotal('LIMPIAR_REGISTROS');
  assert.equal(Resultado.ImagenesFirebaseEliminadas, 2);
  assert.deepEqual([...RutasFirebase], []);
});

test('reporta la limpieza parcial si SQL se limpió pero falla Firebase', async () => {
  Reiniciar();
  FallarEliminacionFirebase = true;
  await assert.rejects(
    Servicio.LimpiarSoloRegistrosTotal('LIMPIAR_REGISTROS'),
    {
      statusCode: 500,
      message: 'Los registros de la base de datos se limpiaron, pero no se pudieron eliminar todas las imágenes de Firebase.'
    }
  );
  assert.equal(Confirmada, true);
});

test('rechaza referencias desde esquemas ajenos y revierte sin eliminar registros', async () => {
  Reiniciar();
  RespuestasConsulta.Referencias = [{
    EsquemaPadre: 'Externo',
    TablaPadre: 'Referencia',
    EsquemaReferenciado: 'Qa',
    TablaReferenciada: 'Caso'
  }];
  await assert.rejects(
    Servicio.LimpiarSoloRegistrosTotal('LIMPIAR_REGISTROS'),
    { statusCode: 409 }
  );
  assert.equal(Consultas.some((Consulta) => Consulta.startsWith('DELETE FROM')), false);
  assert.equal(Confirmada, false);
  assert.equal(Revertida, true);
});

test('exige frase de confirmación antes de abrir una transacción', async () => {
  Reiniciar();
  await assert.rejects(
    Servicio.VaciarTotalBaseDatos('SI'),
    { statusCode: 400 }
  );
  assert.equal(Consultas.length, 0);
});

test('el vaciado total elimina las claves foráneas, tablas y esquemas configurados', async () => {
  Reiniciar();
  const Resultado = await Servicio.VaciarTotalBaseDatos(
    'VACIAR_BASE_DATOS'
  );
  assert.deepEqual(Resultado, {
    EsquemasEliminados: ['Ad', 'Qa'],
    TablasEliminadas: 2,
    ImagenesFirebaseEliminadas: 0
  });
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DROP CONSTRAINT [FK_Caso]]Paso]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DROP TABLE [Qa].[Caso]]Paso]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DROP SCHEMA [Ad]')));
  assert.ok(Consultas.some((Consulta) => Consulta.includes('DROP SCHEMA [Qa]')));
  assert.equal(Confirmada, true);
});

test('revierte el vaciado total y propaga errores SQL', async () => {
  Reiniciar();
  FallarConsulta = 'DROP SCHEMA [Qa]';
  await assert.rejects(
    Servicio.VaciarTotalBaseDatos('VACIAR_BASE_DATOS'),
    /Error SQL simulado/
  );
  assert.equal(Confirmada, false);
  assert.equal(Revertida, true);
});

test('rechaza esquemas inválidos y no ejecuta SQL destructivo', async () => {
  Reiniciar();
  process.env.ESQUEMAS_TABLAS = 'Ad]; DROP TABLE Usuario;--';
  await assert.rejects(
    Servicio.LimpiarSoloRegistrosTotal('LIMPIAR_REGISTROS'),
    { statusCode: 500 }
  );
  assert.equal(Consultas.length, 0);
});

test('limpia solo tablas de réplica, conserva catálogos y usuarios SuperAdmin', async () => {
  Reiniciar();
  ModoReplica = true;
  SuperAdmins = [{ CodigoUsuario: 4 }, { CodigoUsuario: 9 }];
  const Resultado = await Servicio.LimpiarBaseDatosReplicaCliente('LIMPIAR_REPLICA_CLIENTE');
  assert.deepEqual(Resultado, {
    Esquemas: ['Ad', 'Qa'],
    TablasVaciadas: 21,
    TablasConservadas: [
      { Esquema: 'Qa', Tabla: 'EstadoCaso' },
      { Esquema: 'Qa', Tabla: 'Prioridad' },
      { Esquema: 'Qa', Tabla: 'ResultadoEjecucion' },
      { Esquema: 'Qa', Tabla: 'TipoPrueba' }
    ],
    UsuariosSuperAdminConservados: 2,
    ImagenesFirebaseEliminadas: 0
  });
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes('UPDATE [Ad].[Usuario] SET [CodigoRol] = NULL')));
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes('DELETE FROM [Ad].[Usuario] WHERE SuperAdmin IS NULL OR SuperAdmin <> 1')));
  assert.equal(Consultas.filter((Consulta) => Consulta.trimStart().startsWith('DELETE FROM')).length, 21);
  assert.ok(
    Consultas.findIndex((Consulta) =>
      Consulta.includes('DELETE FROM [Ad].[Usuario] WHERE SuperAdmin IS NULL OR SuperAdmin <> 1')) <
    Consultas.findIndex((Consulta) => Consulta.includes('DELETE FROM [Ad].[Rol]'))
  );
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes('NOCHECK CONSTRAINT [FK_Caso_Empresa]')));
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes('WITH CHECK CHECK CONSTRAINT [FK_Caso_Empresa]')));
  assert.equal(Consultas.some((Consulta) =>
    Consulta.includes('NOCHECK CONSTRAINT [CK_Ejecucion]')), false);
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes("DBCC CHECKIDENT (N'[Ad].[Usuario]', RESEED, 9)")));
  assert.ok(Consultas.some((Consulta) =>
    Consulta.includes("DBCC CHECKIDENT (N'[Qa].[CasoPrueba]', RESEED, 0)")));
  assert.equal(Consultas.some((Consulta) => Consulta.includes('DELETE FROM [Qa].[Prioridad]')), false);
  assert.equal(Consultas.some((Consulta) => Consulta.includes('DELETE FROM [Qa].[TipoPrueba]')), false);
  assert.equal(Confirmada, true);
});

test('rechaza réplica sin SuperAdmin o con referencias desde tablas conservadas', async () => {
  Reiniciar();
  ModoReplica = true;
  SuperAdmins = [];
  await assert.rejects(
    Servicio.LimpiarBaseDatosReplicaCliente('LIMPIAR_REPLICA_CLIENTE'),
    { statusCode: 409 }
  );
  assert.equal(Consultas.some((Consulta) => Consulta.startsWith('DELETE FROM')), false);
  assert.equal(Revertida, true);

  Reiniciar();
  ModoReplica = true;
  ReferenciasReplica.push({
    Restriccion: 'FK_Externa_Caso',
    EsquemaPadre: 'dbo', TablaPadre: 'Referencia', ColumnaPadre: 'CodigoCasoPrueba',
    AdmiteNulo: false, EsquemaReferenciado: 'Qa', TablaReferenciada: 'CasoPrueba'
  });
  await assert.rejects(
    Servicio.LimpiarBaseDatosReplicaCliente('LIMPIAR_REPLICA_CLIENTE'),
    { statusCode: 409 }
  );
  assert.equal(Consultas.some((Consulta) => Consulta.startsWith('DELETE FROM')), false);
  assert.equal(Revertida, true);
});
