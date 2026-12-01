const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('IncidenciaUsuario', {
    CodigoIncidenciaUsuario: {
      autoIncrement: true,
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true
    },
    CodigoIncidencia: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Incidencia',
        key: 'CodigoIncidencia'
      },
      unique: "Uq_QaIncidenciaUsuario_Incidencia_Usuario"
    },
    CodigoUsuario: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Usuario',
        key: 'CodigoUsuario'
      },
      unique: "Uq_QaIncidenciaUsuario_Incidencia_Usuario"
    },
    CodigoUsuarioAsignador: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'Usuario',
        key: 'CodigoUsuario'
      }
    },
    FechaAsignacion: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.Sequelize.fn('getdate')
    },
    Estatus: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1
    }
  }, {
    sequelize,
    tableName: 'IncidenciaUsuario',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "Pk_QaIncidenciaUsuario_CodigoIncidenciaUsuario",
        unique: true,
        fields: [
          { name: "CodigoIncidenciaUsuario" },
        ]
      },
      {
        name: "Uq_QaIncidenciaUsuario_Incidencia_Usuario",
        unique: true,
        fields: [
          { name: "CodigoIncidencia" },
          { name: "CodigoUsuario" },
        ]
      },
    ]
  });
};
