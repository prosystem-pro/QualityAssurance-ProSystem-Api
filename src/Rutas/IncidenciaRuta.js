const Express = require('express');
const Router = Express.Router();

const ModeloIncidencia = 'incidencia';
const Tabla = 'Incidencia';

const VerificarToken = require('../FuncionIntermedia/VerificarToken');
const VerificarPermisos = require('../FuncionIntermedia/VerificarPermisos');
const VerificarAlgunPermiso = require('../FuncionIntermedia/VerificarAlgunPermiso');
const { Subir } = require('../FuncionIntermedia/SubirImagen');
const { ListadoPrioridad } = require('../Controladores/CasosDePruebaControlador');
const {
  ObtenerImagenIncidencia,
  AgregarComentarioIncidencia,
  SubirImagenComentarioIncidencia,
  ListadoDesarrolladores,
  ListadoIncidencia,
  ListadoIncidenciaAsignadas,
  ObtenerIncidenciaPorCodigo,
  ObtenerHistorialCaso,
  CrearIncidencia,
  EditarIncidencia,
  CambiarEstadoIncidencia,
  AsignarIncidencia,
  RetirarAsignacion
} = require('../Controladores/IncidenciaControlador');

Router.get(
  `/${ModeloIncidencia}/desarrolladores`,
  VerificarToken,
  VerificarAlgunPermiso([
    { Recurso: 'Incidencia', Permiso: 'CrearIncidencia' },
    { Recurso: 'Incidencia', Permiso: 'AsignarIncidencia' },
    { Recurso: 'EjecucionPrueba', Permiso: 'CrearIncidencia' }
  ]),
  ListadoDesarrolladores
);
Router.get(
  `/${ModeloIncidencia}/prioridades`,
  VerificarToken,
  VerificarAlgunPermiso([
    { Recurso: 'Incidencia', Permiso: 'ListadoPrioridad' },
    { Recurso: 'EjecucionPrueba', Permiso: 'CrearIncidencia' }
  ]),
  ListadoPrioridad
);
Router.get(`/${ModeloIncidencia}/listado`, VerificarToken, VerificarPermisos('ListadoIncidencia', Tabla), ListadoIncidencia);
Router.get(`/${ModeloIncidencia}/mis-asignadas`, VerificarToken, VerificarPermisos('ListadoMisIncidencias', Tabla), ListadoIncidenciaAsignadas);
Router.get(`/${ModeloIncidencia}/:Codigo/comentarios/:CodigoComentario/imagenes/:CodigoImagen`, VerificarToken, VerificarPermisos('VerIncidencia', Tabla), ObtenerImagenIncidencia);
Router.post(`/${ModeloIncidencia}/:Codigo/comentarios`, VerificarToken, VerificarPermisos('VerIncidencia', Tabla), AgregarComentarioIncidencia);
Router.post(
  `/${ModeloIncidencia}/:Codigo/comentarios/:CodigoComentario/imagenes`,
  VerificarToken,
  VerificarPermisos('VerIncidencia', Tabla),
  Subir.single('Imagen'),
  SubirImagenComentarioIncidencia
);
Router.get(`/${ModeloIncidencia}/:Codigo/historial-caso`, VerificarToken, VerificarPermisos('VerIncidencia', Tabla), ObtenerHistorialCaso);
Router.get(`/${ModeloIncidencia}/:Codigo`, VerificarToken, VerificarPermisos('VerIncidencia', Tabla), ObtenerIncidenciaPorCodigo);
Router.post(
  `/${ModeloIncidencia}/crear`,
  VerificarToken,
  VerificarAlgunPermiso(['CrearIncidencia'], ['Incidencia', 'EjecucionPrueba']),
  CrearIncidencia
);
Router.put(`/${ModeloIncidencia}/editar/:Codigo`, VerificarToken, VerificarPermisos('EditarIncidencia', Tabla), EditarIncidencia);
Router.put(`/${ModeloIncidencia}/:Codigo/estado`, VerificarToken, VerificarPermisos('CambiarEstadoIncidencia', Tabla), CambiarEstadoIncidencia);
Router.post(`/${ModeloIncidencia}/:Codigo/asignaciones`, VerificarToken, VerificarPermisos('AsignarIncidencia', Tabla), AsignarIncidencia);
Router.delete(`/${ModeloIncidencia}/:Codigo/asignaciones/:CodigoUsuario`, VerificarToken, VerificarPermisos('RetirarAsignacionIncidencia', Tabla), RetirarAsignacion);

module.exports = Router;
