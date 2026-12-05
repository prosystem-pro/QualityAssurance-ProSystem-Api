const Servicio = require('../Servicios/MantenimientoBaseDatosServicio');
const ManejarError = require('../Utilidades/ErrorControladores');
const ResponderExito = require('../Utilidades/RespuestaExitosaControlador');

const LimpiarSoloRegistrosTotal = async (req, res) => {
  try {
    const Resultado = await Servicio.LimpiarSoloRegistrosTotal(
      req.body?.Confirmacion
    );
    return ResponderExito(res, 'Registros eliminados; la estructura se conservó.', Resultado);
  } catch (Error) {
    return ManejarError(Error, res, 'Error al limpiar los registros de la base de datos');
  }
};

const VaciarTotalBaseDatos = async (req, res) => {
  try {
    const Resultado = await Servicio.VaciarTotalBaseDatos(
      req.body?.Confirmacion
    );
    return ResponderExito(res, 'Se eliminaron las tablas y esquemas configurados.', Resultado);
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
      'Datos de la réplica eliminados; SuperAdmin y catálogos de QA conservados.',
      Resultado
    );
  } catch (Error) {
    return ManejarError(Error, res, 'Error al limpiar la base de datos de la réplica');
  }
};

module.exports = {
  LimpiarSoloRegistrosTotal,
  VaciarTotalBaseDatos,
  LimpiarBaseDatosReplicaCliente
};
