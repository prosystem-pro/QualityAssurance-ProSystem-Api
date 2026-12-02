const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('IncidenciaEvento', {
    CodigoEvento: {
      autoIncrement: true,
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      unique: "Uq_QaIncidenciaEvento_Incidencia_Evento"
    },
    CodigoIncidencia: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Incidencia',
        key: 'CodigoIncidencia'
      },
      unique: "Uq_QaIncidenciaEvento_Incidencia_Evento"
    },
    EstadoAnterior: {
      type: DataTypes.TINYINT,
      allowNull: true
    },
    EstadoNuevo: {
      type: DataTypes.TINYINT,
      allowNull: false
    },
    CodigoUsuario: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Usuario',
        key: 'CodigoUsuario'
      }
    },
    FechaCreacion: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.Sequelize.fn('getdate')
    }
  }, {
    sequelize,
    tableName: 'IncidenciaEvento',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "Idx_QaIncidenciaEvento_Incidencia_Evento",
        fields: [
          { name: "CodigoIncidencia" },
          { name: "CodigoEvento" },
        ]
      },
      {
        name: "Pk_QaIncidenciaEvento_CodigoEvento",
        unique: true,
        fields: [
          { name: "CodigoEvento" },
        ]
      },
      {
        name: "Uq_QaIncidenciaEvento_Incidencia_Evento",
        unique: true,
        fields: [
          { name: "CodigoIncidencia" },
          { name: "CodigoEvento" },
        ]
      },
    ]
  });
};
