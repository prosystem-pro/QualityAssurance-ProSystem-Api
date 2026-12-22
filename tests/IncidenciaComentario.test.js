const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const CrearModelo = (name) => ({ name, associations: {} });
const Relaciones = Object.fromEntries([
  'Incidencia', 'IncidenciaEvento', 'IncidenciaUsuario', 'EjecucionPrueba',
  'EjecucionPruebaDetalle', 'EjecucionPruebaPaso', 'ComentarioEjecucionDetalle',
  'ComentarioEjecucionImagen', 'ResultadoEjecucion', 'CasoPrueba', 'CasoPruebaPaso',
  'Carpeta', 'Prioridad', 'Rol', 'UsuarioEmpresa', 'Usuario'
].map((nombre) => [nombre, CrearModelo(nombre)]));

const Asociar = (origen, destino, tipo, llave, as) => {
  origen.associations[as] = { source: origen, target: destino, associationType: tipo, foreignKey: llave, as };
};
Asociar(Relaciones.Incidencia, Relaciones.EjecucionPruebaDetalle, 'BelongsTo', 'CodigoEjecucionPruebaDetalle', 'Detalle');
Asociar(Relaciones.Incidencia, Relaciones.Prioridad, 'BelongsTo', 'CodigoPrioridad', 'Prioridad');
Asociar(Relaciones.Incidencia, Relaciones.IncidenciaUsuario, 'HasMany', 'CodigoIncidencia', 'Asignaciones');
Asociar(Relaciones.IncidenciaUsuario, Relaciones.Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioAsignado');
Asociar(Relaciones.IncidenciaUsuario, Relaciones.Usuario, 'BelongsTo', 'CodigoUsuarioAsignador', 'UsuarioAsignador');
Asociar(Relaciones.EjecucionPruebaDetalle, Relaciones.EjecucionPrueba, 'BelongsTo', 'CodigoEjecucionPrueba', 'Ejecucion');
Asociar(Relaciones.EjecucionPruebaDetalle, Relaciones.CasoPrueba, 'BelongsTo', 'CodigoCasoPrueba', 'Caso');
Asociar(Relaciones.CasoPrueba, Relaciones.Carpeta, 'BelongsTo', 'CodigoCarpeta', 'Carpeta');
Asociar(Relaciones.EjecucionPruebaDetalle, Relaciones.ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion', 'Resultado');
Asociar(Relaciones.EjecucionPruebaPaso, Relaciones.ResultadoEjecucion, 'BelongsTo', 'CodigoResultadoEjecucion', 'ResultadoPaso');
Asociar(Relaciones.EjecucionPruebaDetalle, Relaciones.Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioCua');
Asociar(Relaciones.EjecucionPruebaDetalle, Relaciones.ComentarioEjecucionDetalle, 'HasMany', 'CodigoEjecucionPruebaDetalle', 'Comentarios');
Asociar(Relaciones.ComentarioEjecucionDetalle, Relaciones.Usuario, 'BelongsTo', 'CodigoUsuario', 'UsuarioComentario');
Asociar(Relaciones.ComentarioEjecucionDetalle, Relaciones.ComentarioEjecucionImagen, 'HasMany', 'CodigoComentario', 'Imagenes');
Asociar(Relaciones.Usuario, Relaciones.Rol, 'BelongsTo', 'CodigoRol', 'Rol');

let comentariosArgumentos;
let imagenArgumentos;
let desarrolladorAsignado = true;
Relaciones.Incidencia.findOne = async () => ({
  get: () => ({
    Detalle: {
      CodigoEjecucionPruebaDetalle: 10,
      Ejecucion: { CodigoEjecucionPrueba: 20 }
    }
  })
});
Relaciones.IncidenciaUsuario.findOne = async () => desarrolladorAsignado ? { CodigoUsuario: 5 } : null;
Relaciones.Rol.findOne = async () => ({ NombreRol: 'Desarrollador' });

const EjecucionPruebaServicio = {
  ValidarAccesoEmpresa: async () => 7,
  ValidarEntero: (valor) => Number(valor),
  ObtenerAsociacion: (origen, destino, tipo, llave) =>
    Object.values(origen.associations).find((asociacion) =>
      asociacion.target === destino &&
      asociacion.associationType === tipo &&
      asociacion.foreignKey === llave),
  ObtenerCodigoUsuarioAutenticado: (datos) => datos.CodigoUsuario,
  ObtenerImagenComentario: () => null,
  AgregarComentariosDetalle: async (...argumentos) => {
    comentariosArgumentos = argumentos;
    return { Comentarios: [] };
  },
  SubirImagenComentario: async (...argumentos) => {
    imagenArgumentos = argumentos;
    return { Comentarios: [] };
  }
};

const CargarOriginal = Module._load;
Module._load = function (solicitud, padre, principal) {
  if (solicitud === '../Modelos/Relaciones') return Relaciones;
  if (solicitud === './EjecucionPruebaServicio') return EjecucionPruebaServicio;
  return CargarOriginal.call(this, solicitud, padre, principal);
};
const Servicio = require('../src/Servicios/IncidenciaServicio');
Module._load = CargarOriginal;

test('guarda el comentario y la imagen en el detalle de ejecución vinculado a la incidencia', async () => {
  comentariosArgumentos = undefined;
  imagenArgumentos = undefined;
  const usuario = { CodigoUsuario: 5, SuperAdmin: 1 };
  const datos = { Texto: 'Corrección aplicada' };
  const archivo = { originalname: 'cambio.png' };

  await Servicio.AgregarComentarioIncidencia(3, datos, 7, usuario);
  await Servicio.SubirImagenComentarioIncidencia(3, 12, archivo, 7, usuario);

  assert.deepEqual(comentariosArgumentos, [20, 10, datos, 7, usuario]);
  assert.deepEqual(imagenArgumentos, [20, 10, 12, archivo, 7, usuario]);
});

test('un desarrollador no asignado no puede comentar la incidencia', async () => {
  desarrolladorAsignado = false;
  comentariosArgumentos = undefined;
  await assert.rejects(
    Servicio.AgregarComentarioIncidencia(3, { Texto: 'Comentario' }, 7, {
      CodigoUsuario: 5,
      CodigoRol: 1
    }),
    { statusCode: 403 }
  );
  assert.equal(comentariosArgumentos, undefined);
  desarrolladorAsignado = true;
});
