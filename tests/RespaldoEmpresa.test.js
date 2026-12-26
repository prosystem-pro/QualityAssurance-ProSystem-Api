const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const TablasMetadata = [
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Columnas: [
      ['CodigoEmpresa', 'int', false, true, 1],
      ['NombreEmpresa', 'varchar', false, false, null]
    ]
  },
  {
    Esquema: 'Ad',
    Tabla: 'Usuario',
    Columnas: [
      ['CodigoUsuario', 'int', false, true, 1],
      ['NombreUsuario', 'varchar', false, false, null],
      ['CodigoRol', 'int', true, false, null]
    ]
  },
  {
    Esquema: 'Ad',
    Tabla: 'UsuarioEmpresa',
    Columnas: [
      ['CodigoUsuarioEmpresa', 'int', false, true, 1],
      ['CodigoUsuario', 'int', false, false, null],
      ['CodigoEmpresa', 'int', false, false, null],
      ['EsEmpresaPrincipal', 'tinyint', false, false, null],
      ['Estatus', 'tinyint', false, false, null]
    ]
  },
  {
    Esquema: 'Ad',
    Tabla: 'Rol',
    Columnas: [
      ['CodigoRol', 'int', false, true, 1],
      ['NombreRol', 'varchar', false, false, null]
    ]
  },
  {
    Esquema: 'Qa',
    Tabla: 'Caso',
    Columnas: [
      ['CodigoCaso', 'int', false, true, 1],
      ['CodigoEmpresa', 'int', false, false, null],
      ['Titulo', 'varchar', false, false, null]
    ]
  }
].flatMap((Tabla) => Tabla.Columnas.map(([Nombre, Tipo, AdmiteNulo, EsIdentity, OrdenClavePrimaria]) => ({
  Esquema: Tabla.Esquema,
  Tabla: Tabla.Tabla,
  Nombre,
  Tipo,
  Longitud: Tipo === 'int' ? 4 : 256,
  Precision: Tipo === 'int' ? 10 : 0,
  Escala: 0,
  AdmiteNulo,
  EsIdentity,
  EsCalculada: false,
  Generada: 0,
  OrdenClavePrimaria,
  SemillaIdentidad: EsIdentity ? '1' : null,
  IncrementoIdentidad: EsIdentity ? '1' : null
})));

const RelacionesMetadata = [
  ['FK_UsuarioEmpresa_Empresa', 'Ad', 'UsuarioEmpresa', 'CodigoEmpresa', 'Ad', 'Empresa', 'CodigoEmpresa'],
  ['FK_UsuarioEmpresa_Usuario', 'Ad', 'UsuarioEmpresa', 'CodigoUsuario', 'Ad', 'Usuario', 'CodigoUsuario'],
  ['FK_Usuario_Rol', 'Ad', 'Usuario', 'CodigoRol', 'Ad', 'Rol', 'CodigoRol'],
  ['FK_Caso_Empresa', 'Qa', 'Caso', 'CodigoEmpresa', 'Ad', 'Empresa', 'CodigoEmpresa']
].map(([Restriccion, EsquemaHija, TablaHija, ColumnaHija, EsquemaPadre, TablaPadre, ColumnaPadre]) => ({
  Restriccion,
  Deshabilitada: 0,
  NoConfiable: 0,
  EsquemaHija,
  TablaHija,
  ColumnaHija,
  EsquemaPadre,
  TablaPadre,
  ColumnaPadre,
  OrdenColumna: 1
}));

const Consultas = [];
const Estado = {
  Empresa: [{ CodigoEmpresa: 3, NombreEmpresa: 'Createli' }],
  Usuario: [{ CodigoUsuario: 7, NombreUsuario: 'Roberto_Dev', Rol: 'Desarrollador' }],
  UsuarioEmpresa: [{
    CodigoUsuarioEmpresa: 50,
    CodigoUsuario: 7,
    CodigoEmpresa: 3,
    EsEmpresaPrincipal: 1,
    Estatus: 1
  }],
  Rol: [{ CodigoRol: 2, NombreRol: 'Desarrollador' }],
  Caso: [{ CodigoCaso: 61, CodigoEmpresa: 3, Titulo: 'Caso de empresa' }],
  Identidades: {
    'Ad.Empresa': 9,
    'Ad.UsuarioEmpresa': 70,
    'Ad.Usuario': 40,
    'Ad.Rol': 2,
    'Qa.Caso': 500
  }
};

const BaseDatos = {
  async transaction() {
    return {
      finished: undefined,
      async commit() { this.finished = 'commit'; },
      async rollback() { this.finished = 'rollback'; }
    };
  },
  async query(Consulta, Opciones = {}) {
    Consultas.push({ Consulta, Opciones });
    const Replacements = Opciones.replacements || {};
    if (Consulta.includes('sp_getapplock')) return [{ ResultadoBloqueo: 0 }];
    if (Consulta.includes('FROM sys.foreign_key_columns')) return RelacionesMetadata;
    if (Consulta.includes('FROM sys.tables t') && Consulta.includes('sys.columns c')) {
      return TablasMetadata;
    }
    if (Consulta.includes('IDENT_CURRENT')) {
      const Coincidencia = Consulta.match(/FROM \[([^\]]+)\]\.\[([^\]]+)\]/);
      return [{
        Maximo: null,
        ValorActual: Estado.Identidades[`${Coincidencia[1]}.${Coincidencia[2]}`] ?? null
      }];
    }
    if (Consulta.includes('FROM [Ad].[Usuario] u') && Consulta.includes('u.CodigoUsuario IN')) {
      return Estado.Usuario
        .filter((Usuario) => Replacements.Codigos.map(String).includes(String(Usuario.CodigoUsuario)))
        .map((Usuario) => ({
          CodigoUsuario: Usuario.CodigoUsuario,
          NombreUsuario: Usuario.NombreUsuario,
          NombreCompleto: null,
          ApellidoCompleto: null,
          NombreRol: Usuario.Rol
        }));
    }
    if (Consulta.includes('FROM [Ad].[Usuario] u') && Consulta.includes('u.NombreUsuario IN')) {
      return Estado.Usuario
        .filter((Usuario) => Replacements.Nombres.includes(Usuario.NombreUsuario))
        .map((Usuario) => ({
          CodigoUsuario: Usuario.CodigoUsuario,
          NombreUsuario: Usuario.NombreUsuario,
          Rol: Usuario.Rol
        }));
    }
    if (Consulta.includes('FROM [Ad].[UsuarioEmpresa]') && Consulta.includes('EsEmpresaPrincipal = 1')) {
      return Estado.UsuarioEmpresa
        .filter((Membresia) =>
          Replacements.Codigos.map(String).includes(String(Membresia.CodigoUsuario)) &&
          Membresia.EsEmpresaPrincipal === 1 &&
          Membresia.Estatus === 1)
        .map((Membresia) => ({ CodigoUsuario: Membresia.CodigoUsuario }));
    }
    if (Consulta.includes('SELECT TOP (1) 1 AS Existe')) return [];
    if (Consulta.includes('FROM [Ad].[Empresa]') && Consulta.includes('NombreEmpresa = :NombreEmpresa')) {
      return Estado.Empresa
        .filter((Empresa) =>
          Empresa.NombreEmpresa === Replacements.NombreEmpresa ||
          (Replacements.NIT !== null && Empresa.NIT === Replacements.NIT))
        .slice(0, 1)
        .map((Empresa) => ({ CodigoEmpresa: Empresa.CodigoEmpresa }));
    }
    if (/^\s*DELETE FROM/i.test(Consulta)) {
      const Coincidencia = Consulta.match(/DELETE FROM \[([^\]]+)\]\.\[([^\]]+)\]/i);
      const Filas = Estado[Coincidencia[2]] || [];
      const Condiciones = [...Consulta.matchAll(/\[([^\]]+)\]\s*=\s*:([A-Za-z0-9_]+)/g)]
        .map(([, Columna, Marcador]) => ({ Columna, Valor: Replacements[Marcador] }));
      Estado[Coincidencia[2]] = Filas.filter((Fila) => !Condiciones.some((Condicion) =>
        String(Fila[Condicion.Columna]) === String(Condicion.Valor)));
      return [];
    }
    if (/^\s*SELECT\b/i.test(Consulta)) {
      const Coincidencia = Consulta.match(/FROM \[([^\]]+)\]\.\[([^\]]+)\]/);
      if (!Coincidencia) return [];
      const Filas = Estado[Coincidencia[2]] || [];
      const Condiciones = [...Consulta.matchAll(/\[([^\]]+)\]\s*=\s*:([A-Za-z0-9_]+)/g)]
        .map(([, Columna, Marcador]) => ({ Columna, Valor: Replacements[Marcador] }));
      if (!Condiciones.length) return Filas;
      return Filas.filter((Fila) => Condiciones.some((Condicion) =>
        String(Fila[Condicion.Columna]) === String(Condicion.Valor)));
    }
    return [];
  }
};

const Imagenes = {
  EsRutaImagenAplicacion: () => false,
  EsImagenValida: () => true,
  DescargarImagenAlmacenamiento: async () => null,
  GuardarImagenAlmacenamientoEnRuta: async () => {},
  ListarImagenesEmpresaAlmacenamiento: async () => [],
  EliminarImagenesAplicacionAlmacenamiento: async () => 0,
  PrepararRespaldoTemporalImagenes: async () => ({ Token: 'restauracion-test', RutasRespaldadas: [] }),
  RestaurarRespaldoTemporalImagenes: async () => {},
  EliminarArchivosTemporalesRestauracion: async () => {}
};

const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../BaseDatos/ConexionBaseDatos') return BaseDatos;
  if (Solicitud === './SubirImagenServicio') return Imagenes;
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const Servicio = require('../src/Servicios/RespaldoEmpresaServicio');
Module._load = CargarOriginal;

const Reiniciar = () => {
  process.env.ESQUEMAS_TABLAS = 'Ad,Qa';
  process.env.CLAVE_CIFRADO_RESPALDOS = Buffer.alloc(32, 7).toString('base64');
  process.env.RESPALDO_LIMITE_MB = '64';
  Consultas.length = 0;
  Estado.Empresa = [{ CodigoEmpresa: 3, NombreEmpresa: 'Createli' }];
  Estado.Usuario = [{ CodigoUsuario: 7, NombreUsuario: 'Roberto_Dev', Rol: 'Desarrollador' }];
  Estado.UsuarioEmpresa = [{
    CodigoUsuarioEmpresa: 50,
    CodigoUsuario: 7,
    CodigoEmpresa: 3,
    EsEmpresaPrincipal: 1,
    Estatus: 1
  }];
  Estado.Rol = [{ CodigoRol: 2, NombreRol: 'Desarrollador' }];
  Estado.Caso = [{ CodigoCaso: 61, CodigoEmpresa: 3, Titulo: 'Caso de empresa' }];
  Estado.Identidades = {
    'Ad.Empresa': 9,
    'Ad.UsuarioEmpresa': 70,
    'Ad.Usuario': 40,
    'Ad.Rol': 2,
    'Qa.Caso': 500
  };
};

const ObtenerRespaldo = async () => (
  Servicio.CrearRespaldoEmpresa(3)
).then((Resultado) => Resultado.Archivo);

test('sincroniza los códigos externos con las nuevas identidades del respaldo', () => {
  const Tablas = [
    { Esquema: 'Qa', Tabla: 'Carpeta', Identidad: 'CodigoCarpeta', Prefijo: 'CRP', Original: 8, Nuevo: 42 },
    { Esquema: 'Qa', Tabla: 'CasoPrueba', Identidad: 'CodigoCasoPrueba', Prefijo: 'CP', Original: 9, Nuevo: 43 },
    { Esquema: 'Qa', Tabla: 'EjecucionPrueba', Identidad: 'CodigoEjecucionPrueba', Prefijo: 'EJP', Original: 12, Nuevo: 44 },
    { Esquema: 'Qa', Tabla: 'Incidencia', Identidad: 'CodigoIncidencia', Prefijo: 'INC', Original: 13, Nuevo: 45 },
    { Esquema: 'Ad', Tabla: 'Empresa', Identidad: 'CodigoEmpresa', CodigoExterno: 'CREATELI-UUID', Original: 3, Nuevo: 10 }
  ];
  const TablasActuales = Tablas.map(({ Esquema, Tabla, Identidad }) => ({
    Esquema,
    Tabla,
    Columnas: [
      { Nombre: Identidad, EsIdentity: true },
      { Nombre: 'CodigoExterno', EsIdentity: false }
    ],
    ColumnasInsertables: [
      { Nombre: Identidad },
      { Nombre: 'CodigoExterno' }
    ]
  }));
  const Manifiesto = {
    Tablas: Tablas.map(({ Esquema, Tabla, Prefijo, CodigoExterno, Original }) => ({
      Esquema,
      Tabla,
      Registros: [[Original, CodigoExterno || `${Prefijo}-${Original}`]]
    }))
  };
  const MapasIdentidades = new Map(Tablas.map(({
    Esquema, Tabla, Identidad, Original, Nuevo
  }) => [
    `${Esquema.toLowerCase()}.${Tabla.toLowerCase()}.${Identidad.toLowerCase()}`,
    new Map([[String(Original), String(Nuevo)]])
  ]));

  const Transformadas = Servicio.HerramientasInternas.TransformarRegistros(
    Manifiesto,
    TablasActuales,
    [],
    MapasIdentidades,
    new Map(),
    new Map()
  );

  assert.deepEqual(Transformadas.map(({ Registros }) => Registros[0]), [
    ['42', 'CRP-42'],
    ['43', 'CP-43'],
    ['44', 'EJP-44'],
    ['45', 'INC-45'],
    ['10', 'CREATELI-UUID']
  ]);
});

test('devuelve los usuarios faltantes sin crear empresa ni insertar registros', async () => {
  Reiniciar();
  const Archivo = await ObtenerRespaldo();
  Estado.Empresa = [];
  Estado.UsuarioEmpresa = [];
  Estado.Caso = [];
  Estado.Usuario = [];
  Consultas.length = 0;

  await assert.rejects(
    Servicio.RestaurarRespaldoEmpresa(Archivo, Servicio.ConfirmacionRestauracionEmpresa),
    (Error) => {
      assert.equal(Error.statusCode, 409);
      assert.equal(Error.datos.RequiereUsuarios, true);
      assert.deepEqual(Error.datos.UsuariosRequeridos, [{
        NombreUsuario: 'Roberto_Dev',
        Rol: 'Desarrollador',
        Motivo: 'No existe'
      }]);
      return true;
    }
  );
  assert.equal(Consultas.some(({ Consulta }) => /INSERT INTO/i.test(Consulta)), false);
  assert.equal(Consultas.some(({ Consulta }) => /NOCHECK CONSTRAINT/i.test(Consulta)), false);
});

test('restaura los datos con nuevos códigos y reasigna al usuario existente por nombre y rol', async () => {
  Reiniciar();
  const Archivo = await ObtenerRespaldo();
  Estado.Empresa = [];
  Estado.UsuarioEmpresa = [{
    CodigoUsuarioEmpresa: 70,
    CodigoUsuario: 31,
    CodigoEmpresa: 99,
    EsEmpresaPrincipal: 1,
    Estatus: 1
  }];
  Estado.Caso = [];
  Estado.Usuario = [{ CodigoUsuario: 31, NombreUsuario: 'Roberto_Dev', Rol: 'Desarrollador' }];
  Consultas.length = 0;

  const Resultado = await Servicio.RestaurarRespaldoEmpresa(
    Archivo,
    Servicio.ConfirmacionRestauracionEmpresa
  );
  assert.equal(Resultado.CodigoEmpresa, 10);
  assert.equal(Resultado.UsuariosReasignados, 1);
  const Inserciones = Consultas.filter(({ Consulta }) => /INSERT INTO/i.test(Consulta));
  assert.equal(Inserciones.some(({ Consulta }) => /INSERT INTO \[Ad\]\.\[Usuario\]/i.test(Consulta)), false);

  const Membresia = Inserciones.find(({ Consulta }) =>
    /INSERT INTO \[Ad\]\.\[UsuarioEmpresa\]/i.test(Consulta));
  assert.equal(Membresia.Opciones.replacements.Valor_0_0, '71');
  assert.equal(Membresia.Opciones.replacements.Valor_0_1, '31');
  assert.equal(Membresia.Opciones.replacements.Valor_0_2, '10');
  assert.equal(Membresia.Opciones.replacements.Valor_0_3, 0);
});

test('rechaza importar si la empresa con el mismo nombre sigue existiendo', async () => {
  Reiniciar();
  const Archivo = await ObtenerRespaldo();
  Consultas.length = 0;
  await assert.rejects(
    Servicio.RestaurarRespaldoEmpresa(Archivo, Servicio.ConfirmacionRestauracionEmpresa),
    { statusCode: 409, message: /Ya existe una empresa/ }
  );
  assert.equal(Consultas.some(({ Consulta }) => /INSERT INTO/i.test(Consulta)), false);
  assert.equal(Consultas.some(({ Consulta }) => /NOCHECK CONSTRAINT/i.test(Consulta)), false);
});

test('elimina la empresa y sus datos sin borrar la cuenta global del usuario', async () => {
  Reiniciar();
  const Resultado = await Servicio.EliminarDatosEmpresa(3, Servicio.ConfirmacionEliminarEmpresa);
  assert.equal(Resultado.RegistrosEliminados, 3);
  assert.equal(Resultado.UsuariosConservados, true);
  assert.deepEqual(Estado.Empresa, []);
  assert.deepEqual(Estado.UsuarioEmpresa, []);
  assert.deepEqual(Estado.Caso, []);
  assert.equal(Estado.Usuario.length, 1);
});
