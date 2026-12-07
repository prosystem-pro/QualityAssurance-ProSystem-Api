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
            : Token === 'Bearer replica' ? 12
              : Token === 'Bearer respaldo' ? 13
                : Token === 'Bearer restaurar' ? 14 : 20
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
          (CodigoRol === 12 && Permiso === 'LimpiarBaseDatosReplicaCliente') ||
          (CodigoRol === 13 && Permiso === 'CrearRespaldoBaseDatos') ||
          (CodigoRol === 14 && Permiso === 'RestaurarRespaldoBaseDatos')
        ) return [Permiso];
        return [];
      }
    };
  }
  if (Solicitud === '../FuncionIntermedia/SubirRespaldoBaseDatos') {
    return (req, res, next) => {
      req.file = { buffer: Buffer.from('respaldo') };
      return next();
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
  if (Solicitud === '../Servicios/RespaldoBaseDatosServicio') {
    return {
      CrearRespaldo: async () => ({
        Archivo: Buffer.from('respaldo'),
        NombreArchivo: 'respaldo.qabackup'
      }),
      RestaurarRespaldo: async (Archivo, Confirmacion) => ({
        TamanoArchivo: Archivo.length,
        Confirmacion
      })
    };
  }
  if (Solicitud === '../Servicios/RespaldoEmpresaServicio') {
    return {
      CrearRespaldoEmpresa: async (CodigoEmpresa) => ({
        Archivo: Buffer.from('empresa'),
        NombreArchivo: `empresa-${CodigoEmpresa}.qacompany`
      }),
      RestaurarRespaldoEmpresa: async (Archivo, Confirmacion) => {
        if (Confirmacion === 'PRECHECK') {
          const ErrorPreflight = new Error('Faltan usuarios requeridos.');
          ErrorPreflight.statusCode = 409;
          ErrorPreflight.esControlado = true;
          ErrorPreflight.datos = {
            RequiereUsuarios: true,
            UsuariosRequeridos: [{ NombreUsuario: 'Roberto_Dev', Rol: 'Desarrollador' }]
          };
          throw ErrorPreflight;
        }
        return { TamanoArchivo: Archivo.length, Confirmacion };
      },
      EliminarDatosEmpresa: async (CodigoEmpresa, Confirmacion) => ({
        CodigoEmpresa: Number(CodigoEmpresa),
        Confirmacion,
        UsuariosConservados: true
      })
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
    'CrearRespaldoBaseDatos',
    'LimpiarBaseDatosReplicaCliente',
    'LimpiarSoloRegistrosTotal',
    'RestaurarRespaldoBaseDatos',
    'VaciarTotalBaseDatos'
  ]);
});

test('publica CrearIncidencia bajo EjecucionPrueba sin cambiar los permisos de Incidencia', () => {
  const PermisosDisponibles = ObtenerTodasLasTablasConPermisos();
  const RecursoEjecucion = PermisosDisponibles.find(
    (Registro) => Registro.Tabla === 'EjecucionPrueba'
  );
  const RecursoIncidencia = PermisosDisponibles.find(
    (Registro) => Registro.Tabla === 'Incidencia'
  );

  assert.ok(RecursoEjecucion.Permisos.includes('CrearIncidencia'));
  assert.ok(RecursoIncidencia.Permisos.includes('CrearIncidencia'));
  assert.ok(RecursoIncidencia.Permisos.includes('ListadoIncidencia'));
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
    const Respaldo = `${Base}/respaldo`;
    const Restaurar = `${Base}/restaurar-respaldo`;
    const RespaldoEmpresa = `${Base}/empresas/7/respaldo`;
    const RestaurarEmpresa = `${Base}/empresas/restaurar-respaldo`;
    const EliminarEmpresa = `${Base}/empresas/7`;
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
    assert.equal((await fetch(Respaldo, {
      headers: { Authorization: 'Bearer usuario' }
    })).status, 403);
    const Descarga = await fetch(Respaldo, {
      headers: { Authorization: 'Bearer respaldo' }
    });
    assert.equal(Descarga.status, 200);
    assert.equal(Descarga.headers.get('content-disposition'), 'attachment; filename="respaldo.qabackup"');
    assert.equal((await fetch(Respaldo, {
      headers: { Authorization: 'Bearer admin' }
    })).status, 200);
    assert.equal((await fetch(Restaurar, Opciones('Bearer usuario', 'RESTAURAR_RESPALDO'))).status, 403);
    assert.equal((await fetch(Restaurar, Opciones('Bearer restaurar', 'RESTAURAR_RESPALDO'))).status, 200);
    const DescargaEmpresa = await fetch(RespaldoEmpresa, {
      headers: { Authorization: 'Bearer respaldo' }
    });
    assert.equal(DescargaEmpresa.status, 200);
    assert.equal(
      DescargaEmpresa.headers.get('content-disposition'),
      'attachment; filename="empresa-7.qacompany"'
    );
    const PreflightEmpresa = await fetch(RestaurarEmpresa, Opciones('Bearer restaurar', 'PRECHECK'));
    assert.equal(PreflightEmpresa.status, 409);
    assert.deepEqual((await PreflightEmpresa.json()).datos.UsuariosRequeridos, [
      { NombreUsuario: 'Roberto_Dev', Rol: 'Desarrollador' }
    ]);
    assert.equal(
      (await fetch(RestaurarEmpresa, Opciones('Bearer restaurar', 'RESTAURAR_RESPALDO_EMPRESA'))).status,
      200
    );
    assert.equal(
      (await fetch(EliminarEmpresa, {
        ...Opciones('Bearer limpiar', 'ELIMINAR_DATOS_EMPRESA'),
        method: 'DELETE'
      })).status,
      200
    );
    assert.equal(
      (await fetch(EliminarEmpresa, {
        ...Opciones('Bearer usuario', 'ELIMINAR_DATOS_EMPRESA'),
        method: 'DELETE'
      })).status,
      403
    );
    assert.equal((await fetch(Limpiar, {
      method: 'GET',
      headers: { Authorization: 'Bearer admin' }
    })).status, 404);
  } finally {
    await new Promise((resolve, reject) =>
      Servidor.close((Error) => Error ? reject(Error) : resolve()));
  }
});
