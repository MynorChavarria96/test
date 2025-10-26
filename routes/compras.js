const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  crearCompra,
  obtenerReporteCompras,
  obtenerCompras,
  obtenerDetalleCompra
} = require('../controllers/comprasController');

// Crear nueva compra
router.post('/', [auth, authorize('farmacia')], crearCompra);

// Obtener reporte de compras de la farmacia
router.get('/report', [auth, authorize('farmacia')], obtenerReporteCompras);

// Obtener compras de la farmacia
router.get('/', [auth, authorize('farmacia')], obtenerCompras);

// Obtener detalle de una compra
router.get('/:id', [auth, authorize('farmacia')], obtenerDetalleCompra);

module.exports = router;