const Servicio = require('../Servicios/MantenimientoBaseDatosServicio');
const ServicioRespaldo = require('../Servicios/RespaldoBaseDatosServicio');
const ServicioRespaldoEmpresa = require('../Servicios/RespaldoEmpresaServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');

const LimpiarSoloRegistrosTotal = async (req, res) => {
  try {
    const Resultado = await Servicio.LimpiarSoloRegistrosTotal(
      req.body?.Confirmacion
    );
    return ResponderExito(
      res,
      'Registros e imágenes de Firebase eliminados; la estructura se conservó.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al limpiar los registros de la base de datos');
  }
};

const VaciarTotalBaseDatos = async (req, res) => {
  try {
    const Resultado = await Servicio.VaciarTotalBaseDatos(
      req.body?.Confirmacion
    );
    return ResponderExito(
      res,
      'Se eliminaron las tablas, esquemas e imágenes de Firebase configurados.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al vaciar la base de datos');
  }
};

const LimpiarBaseDatosReplicaCliente = async (req, res) => {
  try {
    const Resultado = await Servicio.LimpiarBaseDatosReplicaCliente(
      req.body?.Confirmacion
    );
    return ResponderExito(
      res,
      'Datos e imágenes de la réplica eliminados; SuperAdmin y catálogos de QA conservados.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al limpiar la base de datos de la réplica');
  }
};

const CrearRespaldo = async (req, res) => {
  try {
    const Resultado = await ServicioRespaldo.CrearRespaldo();
    return res
      .status(200)
      .type('application/octet-stream')
      .set('Content-Disposition', `attachment; filename="${Resultado.NombreArchivo}"`)
      .send(Resultado.Archivo);
  } catch (Error) {
    return ManejarError(Error, res, 'Error al crear el respaldo de la base de datos');
  }
};

const RestaurarRespaldo = async (req, res) => {
  try {
    if (!req.file?.buffer) {
      const ErrorArchivo = new Error('Debe enviar el archivo de respaldo en el campo Archivo.');
      ErrorArchivo.statusCode = 400;
      ErrorArchivo.esControlado = true;
      throw ErrorArchivo;
    }
    const Resultado = await ServicioRespaldo.RestaurarRespaldo(
      req.file.buffer,
      req.body?.Confirmacion
    );
    const Mensaje = Resultado.ImagenesIncluidasEnRespaldo
      ? 'Respaldo restaurado correctamente; Firebase quedó con las imágenes incluidas en el archivo.'
      : 'Respaldo SQL v1 restaurado; este formato no incluye imágenes de Firebase.';
    return ResponderExito(res, Mensaje, Resultado);
  } catch (Error) {
    return ManejarError(Error, res, 'Error al restaurar el respaldo de la base de datos');
  }
};

const CrearRespaldoEmpresa = async (req, res) => {
  try {
    const Resultado = await ServicioRespaldoEmpresa.CrearRespaldoEmpresa(
      req.params.CodigoEmpresa
    );
    return res
      .status(200)
      .type('application/octet-stream')
      .set('Content-Disposition', `attachment; filename="${Resultado.NombreArchivo}"`)
      .send(Resultado.Archivo);
  } catch (Error) {
    return ManejarError(Error, res, 'Error al crear el respaldo de la empresa');
  }
};

const RestaurarRespaldoEmpresa = async (req, res) => {
  try {
    if (!req.file?.buffer) {
      const ErrorArchivo = new Error('Debe enviar el archivo de respaldo en el campo Archivo.');
      ErrorArchivo.statusCode = 400;
      ErrorArchivo.esControlado = true;
      throw ErrorArchivo;
    }
    const Resultado = await ServicioRespaldoEmpresa.RestaurarRespaldoEmpresa(
      req.file.buffer,
      req.body?.Confirmacion
    );
    return ResponderExito(
      res,
      'Empresa restaurada correctamente. Los usuarios existentes se vincularon a la empresa.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al restaurar el respaldo de la empresa');
  }
};

const EliminarDatosEmpresa = async (req, res) => {
  try {
    const Resultado = await ServicioRespaldoEmpresa.EliminarDatosEmpresa(
      req.params.CodigoEmpresa,
      req.body?.Confirmacion
    );
    return ResponderExito(
      res,
      'Se eliminaron los datos y las imágenes de la empresa; las cuentas de usuario se conservaron.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al eliminar los datos de la empresa');
  }
};

module.exports = {
  LimpiarSoloRegistrosTotal,
  VaciarTotalBaseDatos,
  LimpiarBaseDatosReplicaCliente,
  CrearRespaldo,
  RestaurarRespaldo,
  CrearRespaldoEmpresa,
  RestaurarRespaldoEmpresa,
  EliminarDatosEmpresa
};
