const { Incidencia } = require('../Modelos/Relaciones');
const { QueryTypes } = require('sequelize');
const { LanzarError } = require('../Utilidades/ErrorServicios');

const BloquearIncidencia = async (CodigoIncidencia, Transaccion) => {
  const Filas = await Incidencia.sequelize.query(
    'SELECT CodigoIncidencia FROM Qa.Incidencia WITH (UPDLOCK, ROWLOCK) WHERE CodigoIncidencia = :CodigoIncidencia AND Estatus = 1',
    { replacements: { CodigoIncidencia }, type: QueryTypes.SELECT, transaction: Transaccion }
  );
  if (!Filas.length) throw LanzarError('Incidencia no encontrada.', 404);
};

module.exports = BloquearIncidencia;
