const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');

const PermisosAsignados = new Set();
const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../FuncionIntermedia/VerificarToken') {
    return (req, res, next) => {
      if (!req.header('Authorization')) return res.sendStatus(401);
      req.Datos = { CodigoRol: 7 };
      return next();
    };
  }
  if (Solicitud === '../FuncionIntermedia/VerificarPermisos') {
    return (Permiso, Recurso) => (req, res, next) => {
      if (
        req.header('Permiso') !== Permiso ||
        req.header('Recurso') !== Recurso
      ) return res.sendStatus(403);
      return next();
    };
  }
  if (Solicitud === '../FuncionIntermedia/SubirImagen') {
    return { Subir: { single: () => (_req, _res, next) => next() } };
  }
  if (Solicitud === '../Servicios/PermisoPorRolRecursoServicio') {
    return {
      ObtenerPermisosPorRolYRecurso: async (CodigoRol, Recurso, Permiso) => {
        assert.equal(CodigoRol, 7);
        if (!PermisosAsignados.has(`${Recurso}:${Permiso}`)) {
          const ErrorPermiso = new Error('Permiso no asignado');
          ErrorPermiso.statusCode = 404;
          ErrorPermiso.esControlado = true;
          throw ErrorPermiso;
        }
        return [Permiso];
      }
    };
  }
  if (Solicitud === '../Controladores/CasosDePruebaControlador') {
    return { ListadoPrioridad: (_req, res) => res.sendStatus(200) };
  }
  if (Solicitud === '../Controladores/IncidenciaControlador') {
    const Controlador = {};
    for (const Nombre of [
      'ObtenerImagenIncidencia', 'ListadoDesarrolladores', 'ListadoIncidencia',
      'ListadoIncidenciaAsignadas', 'ObtenerIncidenciaPorCodigo',
      'ObtenerHistorialCaso', 'EditarIncidencia', 'CambiarEstadoIncidencia',
      'AsignarIncidencia', 'RetirarAsignacion', 'AgregarComentarioIncidencia',
      'SubirImagenComentarioIncidencia'
    ]) {
      Controlador[Nombre] = (_req, res) => res.sendStatus(200);
    }
    Controlador.CrearIncidencia = (_req, res) => res.sendStatus(201);
    return Controlador;
  }
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const Router = require('../src/Rutas/IncidenciaRuta');
Module._load = CargarOriginal;

test('CrearIncidencia y los comentarios de incidencia respetan sus permisos', async () => {
  const App = express();
  App.use(express.json());
  App.use('/api', Router);
  const Servidor = await new Promise((resolve) => {
    const Instancia = App.listen(0, '127.0.0.1', () => resolve(Instancia));
  });

  try {
    const Base = `http://127.0.0.1:${Servidor.address().port}/api/incidencia`;
    const OpcionesPost = {
      method: 'POST',
      headers: {
        Authorization: 'Bearer usuario',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ CodigoEjecucionPruebaDetalle: 10 })
    };

    PermisosAsignados.clear();
    PermisosAsignados.add('EjecucionPrueba:CrearIncidencia');
    assert.equal((await fetch(`${Base}/crear`, OpcionesPost)).status, 201);

    const OpcionesPrioridades = {
      headers: { Authorization: 'Bearer usuario' }
    };
    assert.equal((await fetch(`${Base}/prioridades`, OpcionesPrioridades)).status, 200);
    assert.equal((await fetch(`${Base}/desarrolladores`, OpcionesPrioridades)).status, 200);

    const OpcionesSoloEjecucion = {
      headers: {
        Authorization: 'Bearer usuario',
        Permiso: 'CrearIncidencia',
        Recurso: 'EjecucionPrueba'
      }
    };
    assert.equal((await fetch(`${Base}/listado`, OpcionesSoloEjecucion)).status, 403);
    assert.equal((await fetch(`${Base}/1`, OpcionesSoloEjecucion)).status, 403);
    assert.equal((await fetch(`${Base}/desarrolladores`, OpcionesSoloEjecucion)).status, 200);
    assert.equal((await fetch(`${Base}/editar/1`, {
      ...OpcionesSoloEjecucion,
      method: 'PUT'
    })).status, 403);

    PermisosAsignados.clear();
    PermisosAsignados.add('Incidencia:CrearIncidencia');
    assert.equal((await fetch(`${Base}/crear`, OpcionesPost)).status, 201);
    assert.equal((await fetch(`${Base}/prioridades`, OpcionesPrioridades)).status, 403);
    assert.equal((await fetch(`${Base}/desarrolladores`, OpcionesPrioridades)).status, 200);

    PermisosAsignados.clear();
    PermisosAsignados.add('Incidencia:ListadoPrioridad');
    assert.equal((await fetch(`${Base}/prioridades`, OpcionesPrioridades)).status, 200);

    PermisosAsignados.clear();
    PermisosAsignados.add('Incidencia:AsignarIncidencia');
    assert.equal((await fetch(`${Base}/desarrolladores`, OpcionesPrioridades)).status, 200);

    const OpcionesComentario = {
      method: 'POST',
      headers: {
        Authorization: 'Bearer usuario',
        'Content-Type': 'application/json',
        Permiso: 'VerIncidencia',
        Recurso: 'Incidencia'
      },
      body: JSON.stringify({ Texto: 'Corrección aplicada' })
    };
    assert.equal((await fetch(`${Base}/1/comentarios`, OpcionesComentario)).status, 200);
    assert.equal((await fetch(`${Base}/1/comentarios/20/imagenes`, OpcionesComentario)).status, 200);
    assert.equal((await fetch(`${Base}/1/comentarios`, {
      ...OpcionesComentario,
      headers: { ...OpcionesComentario.headers, Permiso: 'EditarDetalleEjecucionPrueba', Recurso: 'EjecucionPrueba' }
    })).status, 403);
  } finally {
    PermisosAsignados.clear();
    await new Promise((resolve, reject) =>
      Servidor.close((Error) => Error ? reject(Error) : resolve())
    );
  }
});
