const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  generarReporteVentas,
  generarReporteCotizaciones,
  generarReporteInventario
} = require('../controllers/reportsController');

// Reporte de Ventas
router.get('/sales', [auth, authorize('farmacia')], generarReporteVentas);

// Reporte de Cotizaciones
router.get('/quotes', [auth, authorize('farmacia')], generarReporteCotizaciones);

// Reporte de Inventario
router.get('/inventory', [auth, authorize('farmacia')], generarReporteInventario);

module.exports = router;