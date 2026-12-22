const Servicio = require('../Servicios/IncidenciaServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');
const ResponderImagen = require('../Utilidades/ResponderImagenControlador');

const ObtenerImagenIncidencia = async (req, res) => {
  try {
    const { Codigo, CodigoComentario, CodigoImagen } = req.params;
    const Imagen = await Servicio.ObtenerImagenIncidencia(
      Codigo, CodigoComentario, CodigoImagen, req.query.CodigoEmpresa, req.Datos
    );
    return await ResponderImagen(res, Imagen);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener la imagen de la incidencia');
  }
};

const AgregarComentarioIncidencia = async (req, res) => {
  try {
    const Creado = await Servicio.AgregarComentarioIncidencia(
      req.params.Codigo, req.body, req.query.CodigoEmpresa, req.Datos
    );
    return ResponderExito(res, 'Se guardó el comentario exitosamente.', Creado, 201);
  } catch (error) {
    return ManejarError(error, res, 'Error al agregar el comentario de la incidencia');
  }
};

const SubirImagenComentarioIncidencia = async (req, res) => {
  try {
    const Actualizado = await Servicio.SubirImagenComentarioIncidencia(
      req.params.Codigo, req.params.CodigoComentario, req.file, req.query.CodigoEmpresa, req.Datos
    );
    return ResponderExito(res, 'Imagen guardada correctamente.', Actualizado, 201);
  } catch (error) {
    return ManejarError(error, res, 'Error al subir la imagen del comentario de la incidencia');
  }
};

const ListadoDesarrolladores = async (req, res) => {
  try {
    const Objeto = await Servicio.ListadoDesarrolladores(req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Listado obtenido correctamente.', Objeto || []);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener los desarrolladores');
  }
};

const ListadoIncidencia = async (req, res) => {
  try {
    const Objeto = await Servicio.ListadoIncidencia(req.query, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Listado obtenido correctamente.', Objeto || []);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener las incidencias');
  }
};

const ListadoIncidenciaAsignadas = async (req, res) => {
  try {
    const Objeto = await Servicio.ListadoIncidenciaAsignadas(req.query, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Listado obtenido correctamente.', Objeto || []);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener las incidencias asignadas');
  }
};

const ObtenerIncidenciaPorCodigo = async (req, res) => {
  try {
    const { Codigo } = req.params;
    const Objeto = await Servicio.ObtenerIncidenciaPorCodigo(Codigo, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Registro obtenido correctamente.', Objeto);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener la incidencia');
  }
};

const ObtenerHistorialCaso = async (req, res) => {
  try {
    const { Codigo } = req.params;
    const Objeto = await Servicio.ObtenerHistorialCaso(Codigo, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Historial obtenido correctamente.', Objeto);
  } catch (error) {
    return ManejarError(error, res, 'Error al obtener el historial del caso');
  }
};

const CrearIncidencia = async (req, res) => {
  try {
    const Creado = await Servicio.CrearIncidencia(req.body, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Se guardó el registro exitosamente.', Creado, 201);
  } catch (error) {
    return ManejarError(error, res, 'Error al crear la incidencia');
  }
};

const EditarIncidencia = async (req, res) => {
  try {
    const { Codigo } = req.params;
    const Actualizado = await Servicio.EditarIncidencia(Codigo, req.body, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Se actualizó el registro exitosamente.', Actualizado);
  } catch (error) {
    return ManejarError(error, res, 'Error al actualizar la incidencia');
  }
};

const CambiarEstadoIncidencia = async (req, res) => {
  try {
    const { Codigo } = req.params;
    const Actualizado = await Servicio.CambiarEstadoIncidencia(Codigo, req.body, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Se actualizó el estado de la incidencia.', Actualizado);
  } catch (error) {
    return ManejarError(error, res, 'Error al cambiar el estado de la incidencia');
  }
};

const AsignarIncidencia = async (req, res) => {
  try {
    const { Codigo } = req.params;
    const Actualizado = await Servicio.AsignarIncidencia(Codigo, req.body, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Se asignó la incidencia exitosamente.', Actualizado, 201);
  } catch (error) {
    return ManejarError(error, res, 'Error al asignar la incidencia');
  }
};

const RetirarAsignacion = async (req, res) => {
  try {
    const { Codigo, CodigoUsuario } = req.params;
    const Actualizado = await Servicio.RetirarAsignacion(Codigo, CodigoUsuario, req.query.CodigoEmpresa, req.Datos);
    return ResponderExito(res, 'Se retiró la asignación exitosamente.', Actualizado);
  } catch (error) {
    return ManejarError(error, res, 'Error al retirar la asignación');
  }
};

module.exports = {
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
};
