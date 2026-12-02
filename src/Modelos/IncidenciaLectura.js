const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('IncidenciaLectura', {
    CodigoIncidenciaLectura: {
      autoIncrement: true,
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true
    },
    CodigoIncidencia: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'IncidenciaEvento',
        key: 'CodigoIncidencia'
      },
      unique: "Uq_QaIncidenciaLectura_Incidencia_Usuario"
    },
    CodigoUsuario: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Usuario',
        key: 'CodigoUsuario'
      },
      unique: "Uq_QaIncidenciaLectura_Incidencia_Usuario"
    },
    UltimoEventoLeido: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'IncidenciaEvento',
        key: 'CodigoIncidencia'
      }
    },
    FechaLectura: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.Sequelize.fn('getdate')
    }
  }, {
    sequelize,
    tableName: 'IncidenciaLectura',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "Pk_QaIncidenciaLectura_CodigoIncidenciaLectura",
        unique: true,
        fields: [
          { name: "CodigoIncidenciaLectura" },
        ]
      },
      {
        name: "Uq_QaIncidenciaLectura_Incidencia_Usuario",
        unique: true,
        fields: [
          { name: "CodigoIncidencia" },
          { name: "CodigoUsuario" },
        ]
      },
    ]
  });
};
