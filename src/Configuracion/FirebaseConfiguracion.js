const { cert, getApps, initializeApp } = require('firebase-admin/app');
const { getStorage } = require('firebase-admin/storage');
const { createPrivateKey } = require('crypto');
const { LanzarError } = require('../Utilidades/ErrorServicios');

const NombreAplicacion = 'almacenamiento-imagenes';

const ObtenerAlmacenamiento = () => {
  const variablesRequeridas = [
    'FIREBASE_PROJECT_ID',
    'FIREBASE_PRIVATE_KEY',
    'FIREBASE_CLIENT_EMAIL',
    'FIREBASE_BUCKET'
  ];
  for (const nombre of variablesRequeridas) {
    if (!process.env[nombre]) {
      throw LanzarError(`Variable de entorno faltante: ${nombre}`, 500, 'Configuracion');
    }
  }

  const ClavePrivada = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n');
  try {
    createPrivateKey(ClavePrivada);
  } catch (error) {
    throw LanzarError('FIREBASE_PRIVATE_KEY no contiene una clave privada válida.', 500, 'Configuracion');
  }

  const aplicacion = getApps().find((app) => app.name === NombreAplicacion) ||
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: ClavePrivada,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL
      }),
      storageBucket: process.env.FIREBASE_BUCKET
    }, NombreAplicacion);

  return getStorage(aplicacion).bucket();
};

module.exports = { ObtenerAlmacenamiento };
