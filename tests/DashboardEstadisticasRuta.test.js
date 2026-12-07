const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const { LanzarError } = require('../src/Utilidades/ErrorServicios');

const manejador = (req, res) => res.json({ success: true });
const controladores = new Proxy({}, { get: () => manejador });
const CargarOriginal = Module._load;
Module._load = function (solicitud, padre, principal) {
  if (solicitud === '../FuncionIntermedia/VerificarToken') {
    return (req, res, next) => {
      if (req.header('Authorization') !== 'Bearer valido') return res.sendStatus(401);
      req.Datos = { CodigoUsuario: 1, CodigoRol: Number(req.header('Rol')), CodigoEmpresa: 7 };
      next();
    };
  }
  if (solicitud === '../Servicios/PermisoPorRolRecursoServicio') {
    return {
      ObtenerPermisosPorRolYRecurso: async (rol, recurso, permiso) => {
        if (rol === 1 && recurso === 'Dashboard' && permiso === 'ListadoDashboard') {
          return ['ListadoDashboard'];
        }
        if (rol === 3 && recurso === 'EjecucionPrueba' && permiso === 'VerEjecucionPrueba') {
          return ['VerEjecucionPrueba'];
        }
        LanzarError('No tienes asignado este permiso.', 404);
      }
    };
  }
  if (solicitud === '../Servicios/EstadisticasServicio') {
    return {
      ObtenerEstadisticasDashboard: async (empresa, usuario) => {
        if (Number(empresa) !== usuario.CodigoEmpresa) LanzarError('Sin acceso a la empresa.', 403);
        return { CodigoEmpresa: Number(empresa), Casos: { Autorizado: true } };
      },
      ObtenerEstadisticasEjecucion: async () => ({ Incidencias: { Autorizado: true, Total: 2 } })
    };
  }
  if (solicitud === '../FuncionIntermedia/SubirImagen') {
    return { Subir: { single: () => (req, res, next) => next() } };
  }
  if ([
    '../Controladores/DashboardControlador',
    '../Controladores/CasosDePruebaControlador',
    '../Controladores/EjecucionPruebaControlador',
    '../Controladores/AvisosIncidenciaControlador',
    '../Controladores/IncidenciaControlador'
  ].includes(solicitud)) return controladores;
  return CargarOriginal.call(this, solicitud, padre, principal);
};
const DashboardRuta = require('../src/Rutas/DashboardRuta');
const CasosRuta = require('../src/Rutas/CasosDePruebaRuta');
const EjecucionRuta = require('../src/Rutas/EjecucionPruebaRuta');
const IncidenciaRuta = require('../src/Rutas/IncidenciaRuta');
Module._load = CargarOriginal;

test('Dashboard no concede acceso a otros módulos ni a estadísticas por ejecución', async () => {
  const app = express();
  app.use('/api', DashboardRuta, CasosRuta, EjecucionRuta, IncidenciaRuta);
  const servidor = await new Promise((resolve) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
  });

  try {
    const base = `http://127.0.0.1:${servidor.address().port}/api`;
    const autorizado = { Authorization: 'Bearer valido', Rol: '1' };
    const dashboard = await fetch(`${base}/dashboard/estadisticas?CodigoEmpresa=7`, { headers: autorizado });
    assert.equal(dashboard.status, 200);
    assert.deepEqual((await dashboard.json()).data, { CodigoEmpresa: 7, Casos: { Autorizado: true } });
    assert.equal((await fetch(`${base}/dashboard/estadisticas?CodigoEmpresa=7`)).status, 401);
    assert.equal((await fetch(`${base}/dashboard/estadisticas?CodigoEmpresa=7`, {
      headers: { Authorization: 'Bearer valido', Rol: '2' }
    })).status, 404);
    assert.equal((await fetch(`${base}/dashboard/estadisticas?CodigoEmpresa=8`, { headers: autorizado })).status, 403);
    for (const ruta of [
      '/casoprueba/listado?CodigoEmpresa=7',
      '/casoprueba/1?CodigoEmpresa=7',
      '/ejecucionprueba/listado?CodigoEmpresa=7',
      '/ejecucionprueba/1?CodigoEmpresa=7',
      '/ejecucionprueba/1/estadisticas?CodigoEmpresa=7',
      '/incidencia/listado?CodigoEmpresa=7',
      '/incidencia/1?CodigoEmpresa=7'
    ]) {
      assert.equal((await fetch(base + ruta, { headers: autorizado })).status, 404, ruta);
    }
  } finally {
    await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
  }
});

test('VerEjecucionPrueba permite las estadísticas, no las operaciones de incidencias', async () => {
  const app = express();
  app.use('/api', EjecucionRuta, IncidenciaRuta);
  const servidor = await new Promise((resolve) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
  });
  try {
    const base = `http://127.0.0.1:${servidor.address().port}/api`;
    const headers = { Authorization: 'Bearer valido', Rol: '3' };
    const rutaEstadisticas = `${base}/ejecucionprueba/1/estadisticas?CodigoEmpresa=7`;
    const respuesta = await fetch(rutaEstadisticas, { headers });
    assert.equal(respuesta.status, 200);
    assert.deepEqual((await respuesta.json()).data.Incidencias, { Autorizado: true, Total: 2 });
    assert.equal((await fetch(rutaEstadisticas)).status, 401);
    assert.equal((await fetch(rutaEstadisticas, {
      headers: { Authorization: 'Bearer valido', Rol: '2' }
    })).status, 404);
    for (const [metodo, ruta] of [
      ['GET', '/incidencia/listado'],
      ['GET', '/incidencia/1'],
      ['POST', '/incidencia/crear'],
      ['GET', '/incidencia/prioridades'],
      ['PUT', '/incidencia/1/estado'],
      ['POST', '/incidencia/1/asignaciones']
    ]) {
      const resultado = await fetch(base + ruta, { method: metodo, headers });
      const CodigoEstadoEsperado =
        ruta === '/incidencia/crear' || ruta === '/incidencia/prioridades' ? 403 : 404;
      assert.equal(resultado.status, CodigoEstadoEsperado, `${metodo} ${ruta}`);
    }
  } finally {
    await new Promise((resolve, reject) => servidor.close((error) => error ? reject(error) : resolve()));
  }
});
