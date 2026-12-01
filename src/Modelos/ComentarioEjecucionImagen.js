const Sequelize = require('sequelize');
module.exports = function(sequelize, DataTypes) {
  return sequelize.define('ComentarioEjecucionImagen', {
    CodigoComentarioImagen: {
      autoIncrement: true,
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true
    },
    CodigoComentario: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'ComentarioEjecucionDetalle',
        key: 'CodigoComentario'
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
    RutaImagen: {
      type: DataTypes.STRING(500),
      allowNull: false,
      unique: "Uq_ComentarioImagen_RutaImagen"
    },
    NombreOriginal: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    TipoContenido: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    TamanoBytes: {
      type: DataTypes.INTEGER,
      allowNull: true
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
    tableName: 'ComentarioEjecucionImagen',
    schema: 'Qa',
    timestamps: false,
    indexes: [
      {
        name: "IX_ComentarioEjecucionImagen_CodigoComentario",
        fields: [
          { name: "CodigoComentario" },
        ]
      },
      {
        name: "Pk_ComentarioEjecucionImagen",
        unique: true,
        fields: [
          { name: "CodigoComentarioImagen" },
        ]
      },
      {
        name: "Uq_ComentarioImagen_RutaImagen",
        unique: true,
        fields: [
          { name: "RutaImagen" },
        ]
      },
    ]
  });
};
