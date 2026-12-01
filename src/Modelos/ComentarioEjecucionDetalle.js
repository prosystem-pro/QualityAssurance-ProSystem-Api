const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('ComentarioEjecucionDetalle', {
    CodigoComentario: {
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
    CodigoUsuario: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'Usuario',
        key: 'CodigoUsuario'
      }
    },
    Texto: {
      type: DataTypes.TEXT,
      allowNull: false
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
    }
  }, {
    sequelize,
    tableName: 'ComentarioEjecucionDetalle',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "Pk_ComentarioEjecucionDetalle",
        unique: true,
        fields: [
          { name: "CodigoComentario" },
        ]
      },
    ]
  });
};
