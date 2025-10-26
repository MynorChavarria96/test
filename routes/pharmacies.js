const express = require('express');
const { body, query } = require('express-validator');
const { auth, authorize } = require('../middleware/auth');
const {
  obtenerFarmacias,
  obtenerFarmaciasCercanas,
  obtenerDetalleFarmacia,
  actualizarPerfilFarmacia,
  obtenerEstadisticasFarmacia,
  buscarFarmacias
} = require('../controllers/pharmaciesController');

const router = express.Router();

// Obtener todas las farmacias (para mostrar en mapa general)
router.get('/', obtenerFarmacias);

// Obtener farmacias cercanas (para mostrar en mapa)
router.get('/nearby', [
  query('lat').isFloat().withMessage('Latitud inválida'),
  query('lng').isFloat().withMessage('Longitud inválida'),
  query('radius').optional().isFloat({ min: 0.1, max: 50 }).withMessage('Radio debe estar entre 0.1 y 50 km')
], obtenerFarmaciasCercanas);

// Buscar farmacias por nombre o ubicación
router.get('/search', [
  query('q').optional().trim().isLength({ min: 2 }),
  query('ciudad').optional().trim(),
  query('departamento').optional().trim()
], buscarFarmacias);

// Obtener estadísticas de la farmacia (solo propietario)
router.get('/profile/stats', [auth, authorize('farmacia')], obtenerEstadisticasFarmacia);

// Actualizar perfil de farmacia (solo propietario)
router.put('/profile', [auth, authorize('farmacia')], [
  body('nombre').optional().trim().isLength({ min: 2 }),
  body('telefono').optional().matches(/^\d{8,15}$/),
  body('direccion.calle').optional().notEmpty(),
  body('direccion.ciudad').optional().notEmpty()
], actualizarPerfilFarmacia);

// Obtener detalles de una farmacia específica
router.get('/:id', obtenerDetalleFarmacia);

module.exports = router;
