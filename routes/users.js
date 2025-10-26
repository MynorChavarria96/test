const express = require('express');
const { body } = require('express-validator');
const { auth, authorize } = require('../middleware/auth');
const {
  obtenerUsuarioPorId,
  obtenerPerfil,
  actualizarPerfil,
  cambiarContrasena,
  obtenerHistorialCotizaciones,
  obtenerEstadisticasUsuario,
  eliminarCuenta,
  buscarUsuarios
} = require('../controllers/usersController');

const router = express.Router();

// Buscar usuarios (solo para admin) - debe ir antes de /:id
router.get('/search', [auth, authorize('admin')], buscarUsuarios);

// Obtener perfil del usuario
router.get('/profile', auth, obtenerPerfil);

// Obtener historial de cotizaciones del usuario (solo clientes)
router.get('/quotations-history', [auth, authorize('cliente')], obtenerHistorialCotizaciones);

// Obtener estadísticas del usuario (solo clientes)
router.get('/stats', [auth, authorize('cliente')], obtenerEstadisticasUsuario);

// Obtener información de un usuario por ID
router.get('/:id', auth, obtenerUsuarioPorId);

// Actualizar perfil del usuario
router.put('/profile', [auth], [
  body('nombre').optional().trim().isLength({ min: 2 }),
  body('telefono').optional().matches(/^\d{8,15}$/),
  body('direccion.calle').optional().trim(),
  body('direccion.ciudad').optional().trim()
], actualizarPerfil);

// Cambiar contraseña
router.put('/change-password', [auth], [
  body('currentPassword').notEmpty().withMessage('Contraseña actual requerida'),
  body('newPassword').isLength({ min: 6 }).withMessage('Nueva contraseña debe tener al menos 6 caracteres'),
  body('confirmPassword').custom((value, { req }) => {
    if (value !== req.body.newPassword) {
      throw new Error('Las contraseñas no coinciden');
    }
    return true;
  })
], cambiarContrasena);

// Eliminar cuenta (marcar como inactiva)
router.delete('/account', [auth], [
  body('password').notEmpty().withMessage('Contraseña requerida para eliminar cuenta'),
  body('confirmacion').equals('ELIMINAR').withMessage('Debe escribir "ELIMINAR" para confirmar')
], eliminarCuenta);

module.exports = router;
