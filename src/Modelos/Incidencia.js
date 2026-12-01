const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('Incidencia', {
    CodigoIncidencia: {
      autoIncrement: true,
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true
    },
    CodigoEjecucionPruebaDetalle: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'EjecucionPruebaDetalle',
        key: 'CodigoEjecucionPruebaDetalle'
      }
    },
    CodigoPrioridad: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Prioridad',
        key: 'CodigoPrioridad'
      }
    },
    Titulo: {
      type: DataTypes.STRING(256),
      allowNull: false
    },
    Descripcion: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    Estado: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1
    },
    Estatus: {
      type: DataTypes.TINYINT,
      allowNull: false,
      defaultValue: 1
    },
    FechaCreacion: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.Sequelize.fn('getdate')
    },
    FechaUltimaModificacion: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: Sequelize.Sequelize.fn('getdate')
    },
    CodigoExterno: {
      type: DataTypes.STRING(32),
      allowNull: true
    }
  }, {
    sequelize,
    tableName: 'Incidencia',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "Pk_QaIncidencia_CodigoIncidencia",
        unique: true,
        fields: [
          { name: "CodigoIncidencia" },
        ]
      },
    ]
  });
};
