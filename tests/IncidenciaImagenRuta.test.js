const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const Module = require('node:module');
const express = require('express');

const original = Module._load;
let parametros;
Module._load = function (solicitud, padre, principal) {
  if (solicitud === '../FuncionIntermedia/VerificarToken') {
    return (req, res, next) => {
      if (req.header('Authorization') !== 'Bearer valido') return res.sendStatus(401);
      req.Datos = { CodigoUsuario: 1 };
      next();
    };
  }
  if (solicitud === '../FuncionIntermedia/VerificarPermisos') {
    return (permiso, recurso) => (req, res, next) => {
      if (recurso !== 'Incidencia' || req.header('Permiso') !== permiso) {
        return res.sendStatus(403);
      }
      next();
    };
  }
  if (solicitud === '../FuncionIntermedia/VerificarAlgunPermiso') {
    return (permisos, recurso) => (req, res, next) => {
      const combinaciones = recurso === undefined
        ? permisos
        : (Array.isArray(recurso) ? recurso : [recurso]).flatMap((nombreRecurso) =>
          permisos.map((permiso) => ({ Permiso: permiso, Recurso: nombreRecurso }))
        );
      if (!combinaciones.some(({ Permiso }) => req.header('Permiso') === Permiso)) {
        return res.sendStatus(403);
      }
      return next();
    };
  }
  if (solicitud === '../Controladores/CasosDePruebaControlador') {
    return { ListadoPrioridad: (req, res) => res.json({ data: [{ CodigoPrioridad: 1 }] }) };
  }
  if (solicitud === '../Servicios/IncidenciaServicio') {
    return {
      ObtenerIncidenciaPorCodigo: async () => ({
        CasoPrueba: { Precondiciones: null, PasosOriginales: [] },
        Detalle: { PasosEjecucion: [] }
      }),
      ObtenerImagenIncidencia: async (...argumentos) => {
        parametros = argumentos;
        return { TipoContenido: 'image/png', Archivo: { createReadStream: () => Readable.from([Buffer.from('imagen')]) } };
      }
    };
  }
  return original.call(this, solicitud, padre, principal);
};
const ruta = require('../src/Rutas/IncidenciaRuta');
Module._load = original;

test('ruta de imagen exige token y VerIncidencia y transmite la imagen privada', async () => {
  const app = express();
  app.use('/api', ruta);
  const servidor = await new Promise((resolve) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
  });
  try {
    const url = `http://127.0.0.1:${servidor.address().port}/api/incidencia/1/comentarios/20/imagenes/30?CodigoEmpresa=2`;
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { Authorization: 'Bearer valido', Permiso: 'VerEjecucionPrueba' } })).status, 403);
    const respuesta = await fetch(url, { headers: { Authorization: 'Bearer valido', Permiso: 'VerIncidencia' } });
    assert.equal(respuesta.status, 200);
    assert.equal(respuesta.headers.get('content-type'), 'image/png');
    assert.equal(respuesta.headers.get('cache-control'), 'private, no-store');
    assert.equal(await respuesta.text(), 'imagen');
    assert.deepEqual(parametros, ['1', '20', '30', '2', { CodigoUsuario: 1 }]);
    const prioridades = `http://127.0.0.1:${servidor.address().port}/api/incidencia/prioridades`;
    assert.equal((await fetch(prioridades)).status, 401);
    assert.equal((await fetch(prioridades, { headers: { Authorization: 'Bearer valido', Permiso: 'VerIncidencia' } })).status, 403);
    const catalogo = await fetch(prioridades, { headers: { Authorization: 'Bearer valido', Permiso: 'ListadoPrioridad' } });
    assert.equal(catalogo.status, 200);
    assert.deepEqual(await catalogo.json(), { data: [{ CodigoPrioridad: 1 }] });
    const incidencia = `http://127.0.0.1:${servidor.address().port}/api/incidencia/1?CodigoEmpresa=2`;
    assert.equal((await fetch(incidencia, { headers: { Authorization: 'Bearer valido', Permiso: 'ListadoPrioridad' } })).status, 403);
    const detalle = await fetch(incidencia, { headers: { Authorization: 'Bearer valido', Permiso: 'VerIncidencia' } });
    assert.equal(detalle.status, 200);
    assert.deepEqual((await detalle.json()).data, {
      CasoPrueba: { Precondiciones: null, PasosOriginales: [] },
      Detalle: { PasosEjecucion: [] }
    });
  } finally {
    await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
  }
});
