const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const express = require('express');
const { ObtenerTodasLasTablasConPermisos } = require('../src/FuncionIntermedia/ObtenerPermisosTablas');

const CargarOriginal = Module._load;
Module._load = function (Solicitud, Padre, Principal) {
  if (Solicitud === '../FuncionIntermedia/VerificarToken') {
    return (req, res, next) => {
      const Token = req.header('Authorization');
      if (!Token) return res.sendStatus(401);
      req.Datos = {
        SuperAdmin: Token === 'Bearer admin' ? 1 : 0,
        CodigoRol: Token === 'Bearer limpiar' ? 10
          : Token === 'Bearer vaciar' ? 11
            : Token === 'Bearer replica' ? 12 : 20
      };
      return next();
    };
  }
  if (Solicitud === '../Servicios/PermisoPorRolRecursoServicio') {
    return {
      ObtenerPermisosPorRolYRecurso: async (CodigoRol, Recurso, Permiso) => {
        assert.equal(Recurso, 'MantenimientoBaseDatos');
        if (
          (CodigoRol === 10 && Permiso === 'LimpiarSoloRegistrosTotal') ||
          (CodigoRol === 11 && Permiso === 'VaciarTotalBaseDatos') ||
          (CodigoRol === 12 && Permiso === 'LimpiarBaseDatosReplicaCliente')
        ) return [Permiso];
        return [];
      }
    };
  }
  if (Solicitud === '../Servicios/MantenimientoBaseDatosServicio') {
    return {
      LimpiarSoloRegistrosTotal: async (Datos, Confirmacion) => ({
        SuperAdmin: Datos.SuperAdmin, Confirmacion
      }),
      VaciarTotalBaseDatos: async (Datos, Confirmacion) => ({
        SuperAdmin: Datos.SuperAdmin, Confirmacion
      }),
      LimpiarBaseDatosReplicaCliente: async (Confirmacion) => ({ Confirmacion })
    };
  }
  return CargarOriginal.call(this, Solicitud, Padre, Principal);
};
const Router = require('../src/Rutas/MantenimientoBaseDatosRuta');
Module._load = CargarOriginal;

test('registra el recurso y los permisos para el mantenimiento en el descubrimiento dinámico', () => {
  const Recurso = ObtenerTodasLasTablasConPermisos().find(
    (Registro) => Registro.Tabla === 'MantenimientoBaseDatos'
  );
  assert.deepEqual(Recurso.Permisos.sort(), [
    'LimpiarBaseDatosReplicaCliente',
    'LimpiarSoloRegistrosTotal',
    'VaciarTotalBaseDatos'
  ]);
});

test('SuperAdmin omite permisos y los demás usuarios requieren permisos específicos', async () => {
  const App = express();
  App.use(express.json());
  App.use('/api', Router);
  const Servidor = await new Promise((resolve) => {
    const instancia = App.listen(0, '127.0.0.1', () => resolve(instancia));
  });

  try {
    const Base = `http://127.0.0.1:${Servidor.address().port}/api/mantenimiento/basedatos`;
    const Limpiar = `${Base}/limpiar-registros`;
    const Vaciar = `${Base}/vaciar-total`;
    const Replica = `${Base}/limpiar-replica-cliente`;
    assert.equal((await fetch(Limpiar, { method: 'POST' })).status, 401);
    assert.equal((await fetch(Limpiar, {
      method: 'POST',
      headers: { Authorization: 'Bearer usuario' }
    })).status, 403);
    const Opciones = (Token, Confirmacion) => ({
      method: 'POST',
      headers: { Authorization: Token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ Confirmacion })
    });
    assert.equal((await fetch(Limpiar, {
      ...Opciones('Bearer limpiar', 'LIMPIAR_REGISTROS')
    })).status, 200);
    assert.equal((await fetch(Limpiar, Opciones('Bearer vaciar', 'LIMPIAR_REGISTROS'))).status, 403);
    assert.equal((await fetch(Vaciar, {
      ...Opciones('Bearer vaciar', 'VACIAR_BASE_DATOS')
    })).status, 200);
    assert.equal((await fetch(Vaciar, Opciones('Bearer limpiar', 'VACIAR_BASE_DATOS'))).status, 403);
    assert.equal((await fetch(Replica, Opciones('Bearer replica', 'LIMPIAR_REPLICA_CLIENTE'))).status, 200);
    assert.equal((await fetch(Replica, Opciones('Bearer limpiar', 'LIMPIAR_REPLICA_CLIENTE'))).status, 403);
    assert.equal((await fetch(Limpiar, Opciones('Bearer admin', 'LIMPIAR_REGISTROS'))).status, 200);
    assert.equal((await fetch(Limpiar, {
      method: 'GET',
      headers: { Authorization: 'Bearer admin' }
    })).status, 404);
  } finally {
    await new Promise((resolve, reject) =>
      Servidor.close((Error) => Error ? reject(Error) : resolve()));
  }
});
