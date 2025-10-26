const express = require('express');
const { body, query } = require('express-validator');
const { auth, authorize } = require('../middleware/auth');
const {
  validarNIT,
  obtenerVentasFarmacia,
  crearVentaDesdeCotizacion,
  crearVentaDirecta,
  obtenerVentasPaginadas,
  obtenerVentaPorId,
  obtenerVentaPorNumero,
  procesarDevolucion
} = require('../controllers/salesController');

const router = express.Router();

// ============= RUTAS DE UTILIDADES =============

// Validar NIT
router.get('/validate-nit/:nit', [auth], validarNIT);

// ============= RUTAS DE FARMACIA (AUTENTICADAS) =============

// Obtener ventas de una farmacia (ruta simple)
router.get('/pharmacy', [auth, authorize('farmacia')], obtenerVentasFarmacia);

// Obtener ventas con paginación y filtros
router.get('/pharmacy/sales', [auth, authorize('farmacia')], [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('startDate').optional().isISO8601().withMessage('Fecha de inicio inválida'),
  query('endDate').optional().isISO8601().withMessage('Fecha de fin inválida'),
  query('metodoPago').optional().trim(),
  query('numeroVenta').optional().isInt({ min: 1 }).toInt(),
  query('clienteNombre').optional().trim()
], obtenerVentasPaginadas);

// Crear venta desde cotización
router.post('/from-quotation/:quotationId', [auth, authorize('farmacia')], crearVentaDesdeCotizacion);

// Crear venta directa (sin cotización)
router.post('/direct', [auth, authorize('farmacia')], [
  body('productos').isArray({ min: 1 }).withMessage('Debe incluir al menos un producto'),
  body('productos.*.producto').isMongoId().withMessage('ID de producto inválido'),
  body('productos.*.cantidad').isInt({ min: 1 }).withMessage('La cantidad debe ser mayor a 0'),
  body('productos.*.precioUnitario').optional().isFloat({ min: 0 }).withMessage('Precio unitario debe ser mayor o igual a 0'),
  body('productos.*.descuento').optional().isFloat({ min: 0 }).withMessage('Descuento debe ser mayor o igual a 0'),
  body('metodoPago').optional().isIn(['efectivo', 'tarjeta', 'transferencia', 'mixto']).withMessage('Método de pago inválido'),
  body('cliente.nombre').optional().trim().isLength({ min: 2 }).withMessage('Nombre del cliente debe tener al menos 2 caracteres'),
  body('cliente.email').optional().isEmail().withMessage('Email inválido'),
  body('cliente.telefono').optional().matches(/^\d{8,15}$/).withMessage('Teléfono debe tener entre 8 y 15 dígitos'),
  body('datos.nit').optional().trim(),
  body('datos.nombre').optional().trim()
], crearVentaDirecta);

// Obtener venta por ID
router.get('/:id', [auth, authorize('farmacia')], obtenerVentaPorId);

// Obtener venta por número
router.get('/by-number/:numeroVenta', [auth, authorize('farmacia')], obtenerVentaPorNumero);

// Procesar devolución de venta
router.post('/:id/return', [auth, authorize('farmacia')], [
  body('motivo').trim().isLength({ min: 5 }).withMessage('El motivo debe tener al menos 5 caracteres'),
  body('productosDevueltos').isArray({ min: 1 }).withMessage('Debe especificar al menos un producto a devolver'),
  body('productosDevueltos.*.productoId').isMongoId().withMessage('ID de producto inválido'),
  body('productosDevueltos.*.cantidad').isInt({ min: 1 }).withMessage('La cantidad a devolver debe ser mayor a 0')
], procesarDevolucion);

module.exports = router;