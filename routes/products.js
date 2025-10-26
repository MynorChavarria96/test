const express = require('express');
const multer = require('multer');
const { body, query } = require('express-validator');
const { auth, authorize } = require('../middleware/auth');
const {
  buscarProductos,
  buscarProductosSimple,
  obtenerCategorias,
  obtenerDetalleProducto,
  crearProducto,
  actualizarProducto,
  obtenerMisProductos,
  actualizarInventario,
  obtenerInventario,
  eliminarProducto,
  buscarProductosFarmacia
} = require('../controllers/productsController');

// Configuración de multer para subida de archivos
const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos de imagen'));
    }
  }
});

const router = express.Router();

// ============= RUTAS PÚBLICAS =============

// Búsqueda pública de productos
router.get('/search', buscarProductos);

// Búsqueda simple de productos
router.get('/search-simple', buscarProductosSimple);

// Obtener categorías disponibles
router.get('/categories', obtenerCategorias);

// Obtener detalle de un producto específico
router.get('/:id/details', obtenerDetalleProducto);

// Obtener producto por ID
router.get('/:id', obtenerDetalleProducto);

// ============= RUTAS DE FARMACIA (AUTENTICADAS) =============

// Búsqueda de productos para farmacia
router.get('/pharmacy/search', [auth, authorize(['farmacia'])], buscarProductosFarmacia);

// Obtener inventario de la farmacia
router.get('/pharmacy/inventory', [auth, authorize('farmacia')], obtenerInventario);

// Obtener productos de la farmacia
router.get('/pharmacy/my-products', [auth, authorize(['farmacia'])], [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().trim(),
  query('categoria').optional().trim(),
  query('sortBy').optional().trim(),
  query('order').optional().isIn(['asc', 'desc']).withMessage('El orden debe ser asc o desc')
], obtenerMisProductos);

// Crear nuevo producto
router.post('/', [auth, authorize('farmacia')], [
  body('nombre').trim().isLength({ min: 2 }).withMessage('El nombre debe tener al menos 2 caracteres'),
  body('descripcion').optional().trim(),
  body('categoria').trim().notEmpty().withMessage('La categoría es requerida'),
  body('laboratorio').optional().trim(),
  body('presentacion').optional().trim(),
  body('precioVenta').isFloat({ min: 0 }).withMessage('El precio debe ser un número mayor a 0'),
  body('stock').isInt({ min: 0 }).withMessage('El stock debe ser un número entero mayor o igual a 0'),
  body('stockMinimo').optional().isInt({ min: 0 }),
  body('requiereReceta').isBoolean().withMessage('Requiere receta debe ser true o false'),
  body('principioActivo').optional().trim(),
  body('concentracion').optional().trim(),
  body('formaFarmaceutica').optional().trim(),
  body('via').optional().trim()
], crearProducto);

// Crear producto con imagen
router.post('/pharmacy/create', [auth, authorize('farmacia')], upload.single('imagen'), [
  body('nombre').trim().isLength({ min: 2 }).withMessage('El nombre debe tener al menos 2 caracteres'),
  body('descripcion').optional().trim(),
  body('categoria').trim().notEmpty().withMessage('La categoría es requerida'),
  body('laboratorio').optional().trim(),
  body('presentacion').optional().trim(),
  body('precioVenta').isFloat({ min: 0 }).withMessage('El precio debe ser un número mayor a 0'),
  body('stock').isInt({ min: 0 }).withMessage('El stock debe ser un número entero mayor o igual a 0'),
  body('stockMinimo').optional().isInt({ min: 0 }),
  body('requiereReceta').isIn(['true', 'false']).withMessage('Requiere receta debe ser true o false'),
  body('principioActivo').optional().trim(),
  body('concentracion').optional().trim(),
  body('formaFarmaceutica').optional().trim(),
  body('via').optional().trim()
], crearProducto);

// Actualizar inventario de producto
router.put('/:id/inventory', [auth, authorize('farmacia')], [
  body('stock').isInt({ min: 0 }).withMessage('El stock debe ser un número entero mayor o igual a 0'),
  body('stockMinimo').optional().isInt({ min: 0 }).withMessage('El stock mínimo debe ser un número entero mayor o igual a 0')
], actualizarInventario);

// Actualizar producto
router.put('/pharmacy/:id', [auth, authorize(['farmacia'])], upload.single('imagen'), [
  body('nombre').trim().isLength({ min: 2 }).withMessage('El nombre debe tener al menos 2 caracteres'),
  body('descripcion').optional().trim(),
  body('categoria').trim().notEmpty().withMessage('La categoría es requerida'),
  body('laboratorio').optional().trim(),
  body('presentacion').optional().trim(),
  body('precioVenta').isFloat({ min: 0 }).withMessage('El precio debe ser un número mayor a 0'),
  body('stock').isInt({ min: 0 }).withMessage('El stock debe ser un número entero mayor o igual a 0'),
  body('stockMinimo').optional().isInt({ min: 0 }),
  body('requiereReceta').optional().isBoolean(),
  body('principioActivo').optional().trim(),
  body('concentracion').optional().trim(),
  body('formaFarmaceutica').optional().trim(),
  body('via').optional().trim()
], actualizarProducto);

// Eliminar producto
router.delete('/pharmacy/:id', [auth, authorize('farmacia')], eliminarProducto);

module.exports = router;