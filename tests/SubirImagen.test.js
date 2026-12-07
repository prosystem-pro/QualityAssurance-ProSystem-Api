const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const Express = require('express');

const archivos = new Map();
const archivoAlmacenamiento = (ruta) => ({
  name: ruta,
  async save(buffer, opciones) {
    archivos.set(ruta, { buffer: Buffer.from(buffer), opciones });
  },
  async delete(opciones = {}) {
    if (!archivos.delete(ruta) && !opciones.ignoreNotFound) {
      throw new Error('Imagen inexistente');
    }
  },
  async copy(destino) {
    const origen = archivos.get(ruta);
    if (!origen) throw new Error('Imagen inexistente');
    archivos.set(destino.name, {
      buffer: Buffer.from(origen.buffer),
      opciones: { ...origen.opciones, metadata: { ...origen.opciones.metadata } }
    });
  },
  async exists() {
    return [archivos.has(ruta)];
  },
  async download() {
    const archivo = archivos.get(ruta);
    if (!archivo) throw new Error('Imagen inexistente');
    return [Buffer.from(archivo.buffer)];
  },
  async getMetadata() {
    const archivo = archivos.get(ruta);
    if (!archivo) throw new Error('Imagen inexistente');
    return [{ ...archivo.opciones.metadata }];
  }
});
const almacenamiento = {
  file(ruta) {
    return archivoAlmacenamiento(ruta);
  },
  async getFiles({ prefix }) {
    return [[...archivos.keys()]
      .filter((ruta) => ruta.startsWith(prefix))
      .map(archivoAlmacenamiento)];
  }
};

const cargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (padre && padre.filename.endsWith('SubirImagenServicio.js') &&
      solicitud === '../Configuracion/FirebaseConfiguracion') {
    return { ObtenerAlmacenamiento: () => almacenamiento };
  }
  return cargarOriginal.call(this, solicitud, padre, principal);
};
const Servicio = require('../src/Servicios/SubirImagenServicio');
const { SubirImagen } = require('../src/Controladores/SubirImagenControlador');
const { Subir } = require('../src/FuncionIntermedia/SubirImagen');
Module._load = cargarOriginal;

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lX8AAAAASUVORK5CYII=',
  'base64'
);

test('guarda y elimina imágenes sin hacerlas públicas', async () => {
  const ruta = await Servicio.SubirImagenAlmacenamiento(
    { buffer: png, mimetype: 'image/png', originalname: '../../nombre.png' },
    'empresa/logos'
  );
  assert.match(ruta, /^empresa\/logos\/[0-9a-f-]+\.png$/);
  const guardado = archivos.get(ruta);
  assert.deepEqual(guardado.buffer, png);
  assert.equal(guardado.opciones.metadata.contentType, 'image/png');
  assert.equal(guardado.opciones.metadata.cacheControl, 'private, no-store');
  assert.equal(guardado.opciones.resumable, false);

  await Servicio.EliminarImagenAlmacenamiento(ruta);
  assert.equal(archivos.has(ruta), false);
  await assert.rejects(Servicio.EliminarImagenAlmacenamiento(ruta), /Imagen inexistente/);
});

test('rechaza contenido y rutas inválidas antes de acceder al almacenamiento', async () => {
  await assert.rejects(
    Servicio.SubirImagenAlmacenamiento({ buffer: Buffer.from('texto'), mimetype: 'image/png' }),
    { statusCode: 400 }
  );
  await assert.rejects(
    Servicio.SubirImagenAlmacenamiento({ buffer: png, mimetype: 'image/png' }, '../privado'),
    { statusCode: 400 }
  );
  assert.throws(() => Servicio.ObtenerArchivoImagen('../otra-carpeta/imagen.png'), {
    statusCode: 400
  });
});

test('reemplaza las imágenes de la aplicación y puede recuperar las anteriores', async () => {
  archivos.clear();
  const imagenAnterior = Buffer.from([0xff, 0xd8, 0xff, 0x11]);
  const rutaAnterior = 'empresa-7/comentarios/anterior.jpg';
  const rutaNueva = 'imagenes/nueva.png';
  archivos.set(rutaAnterior, {
    buffer: imagenAnterior,
    opciones: { metadata: { contentType: 'image/jpeg' } }
  });
  archivos.set('imagenes/huerfana.png', {
    buffer: png,
    opciones: { metadata: { contentType: 'image/png' } }
  });

  const Estado = await Servicio.PrepararReemplazoImagenesAplicacion(new Map([[
    rutaNueva,
    { Ruta: rutaNueva, Contenido: png, TipoContenido: 'image/png' }
  ]]));
  assert.ok(archivos.has(rutaAnterior));
  await Servicio.AplicarReemplazoImagenesAplicacion(Estado);
  assert.deepEqual([...archivos.keys()].filter((ruta) => ruta.startsWith('imagenes/') ||
    ruta.startsWith('empresa-')), [rutaNueva]);

  await Servicio.RevertirReemplazoImagenesAplicacion(Estado);
  assert.deepEqual(archivos.get(rutaAnterior).buffer, imagenAnterior);
  assert.deepEqual(archivos.get('imagenes/huerfana.png').buffer, png);
  await Servicio.EliminarArchivosTemporalesRestauracion(Estado.Token);
  assert.equal([...archivos.keys()].some((ruta) => ruta.startsWith(`${Estado.Token}/`)), false);
});

test('respalda temporalmente solo las imágenes seleccionadas para poder revertir su eliminación', async () => {
  archivos.clear();
  const rutaEmpresa = 'empresa-9/comentarios/imagen.jpg';
  const rutaAjena = 'imagenes/otra.png';
  const imagen = Buffer.from([0xff, 0xd8, 0xff, 0x11]);
  archivos.set(rutaEmpresa, {
    buffer: imagen,
    opciones: { metadata: { contentType: 'image/jpeg' } }
  });
  archivos.set(rutaAjena, {
    buffer: png,
    opciones: { metadata: { contentType: 'image/png' } }
  });

  const Estado = await Servicio.PrepararRespaldoTemporalImagenes([rutaEmpresa]);
  await Servicio.EliminarImagenesAplicacionAlmacenamiento([rutaEmpresa]);
  await Servicio.RestaurarRespaldoTemporalImagenes(Estado);
  assert.deepEqual(archivos.get(rutaEmpresa).buffer, imagen);
  assert.deepEqual(archivos.get(rutaAjena).buffer, png);
  await Servicio.EliminarArchivosTemporalesRestauracion(Estado.Token);
  assert.equal([...archivos.keys()].some((ruta) => ruta.startsWith(`${Estado.Token}/`)), false);
});

test('el middleware y el controlador procesan el archivo y devuelven su ruta', async () => {
  const app = Express();
  app.post('/imagen', Subir.single('Imagen'), SubirImagen);
  const servidor = await new Promise((resolve) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
  });
  const url = `http://127.0.0.1:${servidor.address().port}/imagen`;
  const formulario = (contenido, tipo) => {
    const cuerpo = new FormData();
    cuerpo.append('Imagen', new Blob([contenido], { type: tipo }), 'archivo.png');
    return cuerpo;
  };
  try {
    const respuesta = await fetch(url, {
      method: 'POST',
      body: formulario(png, 'image/png')
    });
    assert.equal(respuesta.status, 201);
    const { data } = await respuesta.json();
    assert.match(data.RutaImagen, /^imagenes\/[0-9a-f-]+\.png$/);
    assert.ok(archivos.has(data.RutaImagen));

    const tipoInvalido = await fetch(url, {
      method: 'POST',
      body: formulario(png, 'text/plain')
    });
    assert.equal(tipoInvalido.status, 400);

    const demasiadoGrande = await fetch(url, {
      method: 'POST',
      body: formulario(Buffer.alloc(5 * 1024 * 1024 + 1), 'image/png')
    });
    assert.equal(demasiadoGrande.status, 400);
    await Servicio.EliminarImagenAlmacenamiento(data.RutaImagen);
  } finally {
    await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
  }
});
