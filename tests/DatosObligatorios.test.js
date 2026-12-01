const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const Empresa = {
  findOne: async () => ({ NombreEmpresa: 'Actual', update: async () => {} }),
  create: async (datos) => datos
};
const Usuario = { create: async (datos) => ({ toJSON: () => ({ ...datos }) }), findOne: async () => ({ SuperAdmin: null }) };

const cargarOriginal = Module._load;
Module._load = function(solicitud, padre, principal) {
  if (solicitud === '../Modelos/Relaciones') {
    if (padre.filename.endsWith('EmpresaServicio.js')) return { Empresa };
    if (padre.filename.endsWith('UsuarioServicio.js')) return { Usuario, Rol: {} };
  }
  return cargarOriginal.call(this, solicitud, padre, principal);
};
const EmpresaServicio = require('../src/Servicios/EmpresaServicio');
const UsuarioServicio = require('../src/Servicios/UsuarioServicio');
Module._load = cargarOriginal;

test('empresa exige nombre, dirección y teléfono al crear y no permite vaciarlos al editar', async () => {
  await assert.rejects(
    EmpresaServicio.Crear({ NombreEmpresa: ' ', Direccion: 'x' }),
    { message: 'Campos obligatorios: Nombre de la empresa, Teléfono', statusCode: 400 }
  );
  await assert.rejects(
    EmpresaServicio.Editar(1, { Direccion: '' }),
    { message: 'Campos obligatorios: Dirección' }
  );
  await EmpresaServicio.Editar(1, { Eslogan: 'sin obligatorios' });
});

test('usuario exige usuario y clave al crear y no permite vaciar el usuario al editar', async () => {
  await assert.rejects(
    UsuarioServicio.Crear({ NombreUsuario: '' }),
    { message: 'Campos obligatorios: Usuario, Clave', statusCode: 400 }
  );
  await assert.rejects(
    UsuarioServicio.Editar(1, { NombreUsuario: '  ' }),
    { message: 'Campos obligatorios: Usuario' }
  );
});
