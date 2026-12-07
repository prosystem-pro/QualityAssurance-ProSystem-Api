const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const Crypto = require('node:crypto');
const Zlib = require('node:zlib');

const Consultas = [];
let Confirmada;
let Revertida;
let FallarInsercion;
const ImagenesFirebase = new Map();
const EstadosTemporales = new Map();
const ContenidoImagen = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
const RutaImagen = 'imagenes/logo.jpg';
const ClonarImagen = (Imagen) => ({
  Contenido: Buffer.from(Imagen.Contenido),
  TipoContenido: Imagen.TipoContenido
});
const ServicioImagenes = {
  EsImagenValida: ({ buffer, mimetype }) =>
    mimetype === 'image/jpeg' &&
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff,
  EsRutaImagenAplicacion: (Ruta) =>
    /^(?:imagenes\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|gif|webp)|empresa-\d+\/comentarios\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|gif|webp))$/i
      .test(Ruta),
  DescargarImagenAlmacenamiento: async (Ruta) => ImagenesFirebase.get(Ruta) || null,
  GuardarImagenAlmacenamientoEnRuta: async (Ruta, Contenido, TipoContenido) => {
    ImagenesFirebase.set(Ruta, { Contenido: Buffer.from(Contenido), TipoContenido });
  },
  EliminarImagenesAplicacionAlmacenamiento: async (Rutas) => {
    for (const Ruta of Rutas) ImagenesFirebase.delete(Ruta);
    return Rutas.length;
  },
  PrepararReemplazoImagenesAplicacion: async (ArchivosRespaldo) => {
    const Token = `restauracion-${require('node:crypto').randomUUID()}`;
    const Estado = {
      Token,
      RutasAnteriores: [...ImagenesFirebase.keys()],
      RutasNuevas: [...ArchivosRespaldo.keys()],
      Aplicado: false
    };
    EstadosTemporales.set(Token, {
      Anteriores: new Map([...ImagenesFirebase].map(([Ruta, Imagen]) => [Ruta, ClonarImagen(Imagen)])),
      Respaldo: new Map([...ArchivosRespaldo].map(([Ruta, Imagen]) => [Ruta, {
        Contenido: Buffer.from(Imagen.Contenido),
        TipoContenido: Imagen.TipoContenido
      }]))
    });
    return Estado;
  },
  AplicarReemplazoImagenesAplicacion: async (Estado) => {
    const Temporales = EstadosTemporales.get(Estado.Token);
    ImagenesFirebase.clear();
    for (const [Ruta, Imagen] of Temporales.Respaldo) {
      ImagenesFirebase.set(Ruta, ClonarImagen(Imagen));
    }
    Estado.Aplicado = true;
  },
  RevertirReemplazoImagenesAplicacion: async (Estado) => {
    const Temporales = EstadosTemporales.get(Estado.Token);
    ImagenesFirebase.clear();
    for (const [Ruta, Imagen] of Temporales.Anteriores) {
      ImagenesFirebase.set(Ruta, ClonarImagen(Imagen));
    }
    Estado.Aplicado = false;
  },
  EliminarArchivosTemporalesRestauracion: async (Token) => {
    EstadosTemporales.delete(Token);
  }
};
const RespuestaTransaccion = {
  finished: undefined,
  commit: async function () {
    Confirmada = true;
    this.finished = 'commit';
  },
  rollback: async function () {
    Revertida = true;
    this.finished = 'rollback';
  }
};

const Columnas = [
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Nombre: 'CodigoEmpresa',
    Tipo: 'int',
    Longitud: 4,
    Precision: 10,
    Escala: 0,
    AdmiteNulo: '0',
    EsIdentity: '1',
    EsCalculada: '0',
    Generada: '0',
    OrdenClavePrimaria: 1,
    SemillaIdentidad: 1,
    IncrementoIdentidad: 1
  },
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Nombre: 'Nombre',
    Tipo: 'nvarchar',
    Longitud: 200,
    Precision: 0,
    Escala: 0,
    AdmiteNulo: '0',
    EsIdentity: '0',
    EsCalculada: '0',
    Generada: '0',
    OrdenClavePrimaria: null,
    SemillaIdentidad: null,
    IncrementoIdentidad: null
  },
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Nombre: 'Logo',
    Tipo: 'varbinary',
    Longitud: -1,
    Precision: 0,
    Escala: 0,
    AdmiteNulo: '1',
    EsIdentity: '0',
    EsCalculada: '0',
    Generada: '0',
    OrdenClavePrimaria: null,
    SemillaIdentidad: null,
    IncrementoIdentidad: null
  },
  {
    Esquema: 'Ad',
    Tabla: 'Empresa',
    Nombre: 'ImagenUrl',
    Tipo: 'nvarchar',
    Longitud: 400,
    Precision: 0,
    Escala: 0,
    AdmiteNulo: '1',
    EsIdentity: '0',
    EsCalculada: '0',
    Generada: '0',
    OrdenClavePrimaria: null,
    SemillaIdentidad: null,
    IncrementoIdentidad: null
  }
];

const BaseDatos = {
  transaction: async () => {
    RespuestaTransaccion.finished = undefined;
    return RespuestaTransaccion;
  },
  query: async (Consulta, Opciones = {}) => {
    Consultas.push({ Consulta, Opciones });
    if (FallarInsercion && Consulta.includes('INSERT INTO')) {
      throw new Error('Error de inserción simulado');
    }
    if (Consulta.includes('sp_getapplock')) return [{ ResultadoBloqueo: 0 }];
    if (Consulta.includes('FROM sys.schemas')) return [{ Nombre: 'Ad' }];
    if (Consulta.includes('sys.columns c')) return Columnas;
    if (Consulta.includes('SELECT [CodigoEmpresa], [Nombre], [Logo], [ImagenUrl]')) {
      return [{
        CodigoEmpresa: 7,
        Nombre: 'Createli',
        Logo: Buffer.from([0, 7, 255]),
        ImagenUrl: RutaImagen
      }];
    }
    if (Consulta.includes('SELECT MAX([CodigoEmpresa])')) return [{ Maximo: 7 }];
    return [];
  }
};

const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../BaseDatos/ConexionBaseDatos') return BaseDatos;
  if (Solicitud === './SubirImagenServicio') return ServicioImagenes;
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const Servicio = require('../src/Servicios/RespaldoBaseDatosServicio');
Module._load = CargarOriginal;

const Reiniciar = () => {
  process.env.ESQUEMAS_TABLAS = 'Ad';
  process.env.RESPALDO_LIMITE_MB = '1';
  process.env.CLAVE_CIFRADO_RESPALDOS = Buffer.alloc(32, 3).toString('base64');
  ImagenesFirebase.clear();
  EstadosTemporales.clear();
  ImagenesFirebase.set(RutaImagen, {
    Contenido: Buffer.from(ContenidoImagen),
    TipoContenido: 'image/jpeg'
  });
  Consultas.length = 0;
  Confirmada = false;
  Revertida = false;
  FallarInsercion = false;
  RespuestaTransaccion.finished = undefined;
};

const CrearRespaldoV1 = (ArchivoV2) => {
  const Clave = Buffer.from(process.env.CLAVE_CIFRADO_RESPALDOS, 'base64');
  const Descifrador = Crypto.createDecipheriv('aes-256-gcm', Clave, ArchivoV2.subarray(8, 20));
  Descifrador.setAuthTag(ArchivoV2.subarray(20, 36));
  const Comprimido = Buffer.concat([
    Descifrador.update(ArchivoV2.subarray(36)),
    Descifrador.final()
  ]);
  const ContenidoV2 = Zlib.gunzipSync(Comprimido);
  const TamanoManifiesto = ContenidoV2.readUInt32BE(0);
  const Paquete = JSON.parse(ContenidoV2.toString(
    'utf8',
    4,
    4 + TamanoManifiesto
  ));
  Paquete.Version = 1;
  delete Paquete.ArchivosFirebase;
  delete Paquete.ArchivosFirebaseOmitidos;

  const Cifrador = Crypto.createCipheriv('aes-256-gcm', Clave, Buffer.alloc(12, 9));
  const Cifrado = Buffer.concat([
    Cifrador.update(Zlib.gzipSync(Buffer.from(JSON.stringify(Paquete), 'utf8'))),
    Cifrador.final()
  ]);
  return Buffer.concat([
    Buffer.from('QABKUP01'),
    Buffer.alloc(12, 9),
    Cifrador.getAuthTag(),
    Cifrado
  ]);
};

test('crea y restaura un respaldo cifrado con registros e identidad', async () => {
  Reiniciar();
  const Respaldo = await Servicio.CrearRespaldo();
  assert.ok(Respaldo.Archivo.subarray(0, 8).equals(Buffer.from('QABKUP02')));
  assert.equal(Respaldo.TablasRespaldadas, 1);
  assert.equal(Respaldo.RegistrosRespaldados, 1);
  assert.equal(Confirmada, true);

  Consultas.length = 0;
  Confirmada = false;
  ImagenesFirebase.clear();
  ImagenesFirebase.set(RutaImagen, {
    Contenido: Buffer.from([0xff, 0xd8, 0xff, 0x55]),
    TipoContenido: 'image/jpeg'
  });
  ImagenesFirebase.set('imagenes/huerfana.jpg', {
    Contenido: Buffer.from([0xff, 0xd8, 0xff, 0x66]),
    TipoContenido: 'image/jpeg'
  });
  const Resultado = await Servicio.RestaurarRespaldo(
    Respaldo.Archivo,
    'RESTAURAR_RESPALDO'
  );
  assert.deepEqual(Resultado, {
    Esquemas: ['Ad'],
    TablasRestauradas: 1,
    RegistrosRestaurados: 1,
    VersionRespaldo: 2,
    ImagenesIncluidasEnRespaldo: true,
    ImagenesRestauradas: 1,
    ImagenesOmitidas: 0
  });
  assert.ok(Consultas.some(({ Consulta }) => Consulta === 'DELETE FROM [Ad].[Empresa];'));
  const Insercion = Consultas.find(({ Consulta }) =>
    Consulta.includes('SET IDENTITY_INSERT [Ad].[Empresa] ON;') &&
    Consulta.includes('INSERT INTO [Ad].[Empresa]') &&
    Consulta.includes('SET IDENTITY_INSERT [Ad].[Empresa] OFF;'));
  assert.ok(Insercion);
  assert.deepEqual(Insercion.Opciones.replacements, {
    Valor_0_0: 7,
    Valor_0_1: 'Createli',
    Valor_0_2: Buffer.from([0, 7, 255]),
    Valor_0_3: RutaImagen
  });
  assert.deepEqual(ImagenesFirebase.get(RutaImagen), {
    Contenido: ContenidoImagen,
    TipoContenido: 'image/jpeg'
  });
  assert.deepEqual([...ImagenesFirebase.keys()], [RutaImagen]);
  assert.equal(EstadosTemporales.size, 0);
  assert.ok(Consultas.some(({ Consulta }) =>
    Consulta.includes("DBCC CHECKIDENT (N'[Ad].[Empresa]', RESEED, 7)")));
  assert.equal(Confirmada, true);
  assert.equal(Revertida, false);
});

test('rechaza un archivo manipulado antes de abrir una transacción', async () => {
  Reiniciar();
  const Respaldo = await Servicio.CrearRespaldo();
  const ArchivoAlterado = Buffer.from(Respaldo.Archivo);
  ArchivoAlterado[ArchivoAlterado.length - 1] ^= 1;
  Consultas.length = 0;
  Confirmada = false;
  await assert.rejects(
    Servicio.RestaurarRespaldo(ArchivoAlterado, 'RESTAURAR_RESPALDO'),
    { statusCode: 400 }
  );
  assert.equal(Consultas.length, 0);
  assert.equal(Confirmada, false);
});

test('rechaza otro alcance de esquemas antes de modificar tablas', async () => {
  Reiniciar();
  const Respaldo = await Servicio.CrearRespaldo();
  process.env.ESQUEMAS_TABLAS = 'Ad,Qa';
  Consultas.length = 0;
  await assert.rejects(
    Servicio.RestaurarRespaldo(Respaldo.Archivo, 'RESTAURAR_RESPALDO'),
    { statusCode: 409 }
  );
  assert.equal(Consultas.length, 0);
});

test('revierte la restauración si falla una inserción y desactiva IDENTITY_INSERT en el mismo lote', async () => {
  Reiniciar();
  const Respaldo = await Servicio.CrearRespaldo();
  Consultas.length = 0;
  Confirmada = false;
  Revertida = false;
  ImagenesFirebase.clear();
  const ImagenAnterior = Buffer.from([0xff, 0xd8, 0xff, 0x55]);
  ImagenesFirebase.set(RutaImagen, {
    Contenido: Buffer.from(ImagenAnterior),
    TipoContenido: 'image/jpeg'
  });
  ImagenesFirebase.set('imagenes/huerfana.jpg', {
    Contenido: Buffer.from([0xff, 0xd8, 0xff, 0x66]),
    TipoContenido: 'image/jpeg'
  });
  FallarInsercion = true;
  await assert.rejects(
    Servicio.RestaurarRespaldo(Respaldo.Archivo, 'RESTAURAR_RESPALDO'),
    /Error de inserción simulado/
  );
  assert.equal(Consultas.some(({ Consulta }) =>
    Consulta.includes('SET IDENTITY_INSERT [Ad].[Empresa] ON;') &&
    Consulta.includes('INSERT INTO [Ad].[Empresa]') &&
    Consulta.includes('SET IDENTITY_INSERT [Ad].[Empresa] OFF;')), true);
  assert.equal(Confirmada, false);
  assert.equal(Revertida, true);
  assert.deepEqual(ImagenesFirebase.get(RutaImagen), {
    Contenido: ImagenAnterior,
    TipoContenido: 'image/jpeg'
  });
  assert.equal(ImagenesFirebase.has('imagenes/huerfana.jpg'), true);
  assert.equal(EstadosTemporales.size, 0);
});

test('no crea un respaldo cuando falta una imagen activa referenciada por SQL', async () => {
  Reiniciar();
  ImagenesFirebase.clear();
  await assert.rejects(
    Servicio.CrearRespaldo(),
    { statusCode: 409 }
  );
  assert.equal(Confirmada, false);
  assert.equal(Revertida, true);
});

test('mantiene compatibilidad con respaldos v1 que solo contienen SQL', async () => {
  Reiniciar();
  const RespaldoV2 = await Servicio.CrearRespaldo();
  const RespaldoV1 = CrearRespaldoV1(RespaldoV2.Archivo);
  ImagenesFirebase.set('imagenes/actual.jpg', {
    Contenido: Buffer.from([0xff, 0xd8, 0xff, 0x22]),
    TipoContenido: 'image/jpeg'
  });
  const ImagenesAntes = new Map(ImagenesFirebase);
  const Resultado = await Servicio.RestaurarRespaldo(RespaldoV1, 'RESTAURAR_RESPALDO');
  assert.equal(Resultado.VersionRespaldo, 1);
  assert.equal(Resultado.ImagenesIncluidasEnRespaldo, false);
  assert.equal(Resultado.ImagenesRestauradas, 0);
  assert.equal(Resultado.ImagenesOmitidas, 0);
  assert.deepEqual(ImagenesFirebase, ImagenesAntes);
});
