const express = require('express');
const { body, validationResult, query } = require('express-validator');
const { auth, authorize } = require('../middleware/auth');
const quotationController = require('../controllers/quotationController');
const Cotizacion = require('../models/Cotizacion');

const router = express.Router();

// Obtener cotizaciones de la farmacia
router.get('/pharmacy', [auth, authorize('farmacia')], async (req, res) => {
    try {
        const { estado, page = 1, limit = 10 } = req.query;
        
        // Construir el filtro base
        const filter = { farmacia: req.user.farmaciaId };
        
        // Agregar filtro de estado si se proporciona
        if (estado) {
            filter.estado = estado;
        }

        // Calcular skip para paginación
        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Buscar cotizaciones
        const cotizaciones = await Cotizacion
            .find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .populate([
                { path: 'cliente', select: 'nombre email telefono' },
                { path: 'productos.producto', select: 'nombre precio presentacion' }
            ]);

        // Contar total de documentos para la paginación
        const total = await Cotizacion.countDocuments(filter);

        res.json({
            success: true,
            data: {
                cotizaciones,
                pagination: {
                    total,
                    page: parseInt(page),
                    pages: Math.ceil(total / parseInt(limit))
                }
            }
        });
    } catch (error) {
        console.error('Error obteniendo cotizaciones de la farmacia:', error);
        res.status(500).json({ 
            success: false,
            message: 'Error al obtener las cotizaciones',
            error: error.message
        });
    }
});

router.post('/', [
    auth,
    authorize('cliente'),
    body('farmaciaId').isMongoId().withMessage('ID de farmacia inválido'),
    body('productos').isArray({ min: 1 }).withMessage('Debe incluir al menos un producto'),
    body('productos.*.productoId').isMongoId().withMessage('ID de producto inválido'),
    body('productos.*.cantidad').isInt({ min: 1 }).withMessage('Cantidad debe ser mayor a 0'),
    body('metodoEntrega')
        .optional()
        .isIn(['recoger_farmacia', 'entrega_domicilio'])
        .withMessage('Método de entrega inválido'),
    body('direccionEntrega')
        .custom((value, { req }) => {
            if (req.body.metodoEntrega === 'entrega_domicilio' && !value) {
                throw new Error('La dirección de entrega es requerida para entregas a domicilio');
            }
            return true;
        })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        if (!req.user || !req.user._id) {
            return res.status(401).json({ message: 'Usuario no autenticado correctamente' });
        }

        const quotation = await quotationController.createQuotation(req.body, req.user._id);
        return res.status(201).json(quotation);
    } catch (error) {
        console.error('Error al crear cotización:', error);
        if (error.message === 'Farmacia no disponible' || error.message === 'Esta farmacia no acepta cotizaciones') {
            return res.status(404).json({ message: error.message });
        }
        return res.status(400).json({ message: error.message });
    }
});

// Obtener cotización por número (para farmacias)
router.get('/by-number/:number', [auth, authorize('farmacia')], async (req, res) => {
    try {
        console.log('Buscando cotización:', {
            numeroIdentificador: req.params.number,
            farmaciaId: req.user.farmaciaId
        });

        const cotizacion = await Cotizacion.findOne({
            numeroIdentificador: req.params.number
        }).populate([
            { 
                path: 'cliente',
                select: 'nombre email telefono nit direccion'
            },
            {
                path: 'productos.producto',
                select: 'nombre precio stock presentacion'
            },
            {
                path: 'farmacia'
            }
        ]);

        if (!cotizacion) {
            return res.status(404).json({
                success: false,
                message: 'Cotización no encontrada'
            });
        }

        // Verifica si la cotización pertenece a la farmacia
        const cotizacionFarmaciaId = cotizacion.farmacia._id || cotizacion.farmacia;
        
        if (cotizacionFarmaciaId.toString() !== req.user.farmaciaId) {
            console.log('IDs no coinciden:', {
                cotizacionFarmacia: cotizacionFarmaciaId.toString(),
                usuarioFarmacia: req.user.farmaciaId,
                cotizacionCompleta: cotizacion
            });
            return res.status(403).json({
                success: false,
                message: 'Esta cotización no pertenece a tu farmacia',
                debug: {
                    cotizacionFarmacia: cotizacionFarmaciaId.toString(),
                    usuarioFarmacia: req.user.farmaciaId
                }
            });
        }

        res.json({
            success: true,
            data: {
                cotizacion
            }
        });
    } catch (error) {
        console.error('Error al buscar cotización por número:', error);
        res.status(500).json({
            success: false,
            message: 'Error al buscar la cotización',
            error: error.message
        });
    }
});

// Obtener cotizaciones del cliente autenticado
router.get('/my-quotations', [
    auth,
    authorize('cliente')
], async (req, res) => {
    try {
        console.log('Usuario autenticado:', req.user); // Para debugging
        const { estado, page = 1, limit = 10 } = req.query;

        // Construir el filtro base
        const filter = { cliente: req.user._id };
        
        // Agregar filtro de estado si se proporciona
        if (estado) {
            filter.estado = estado;
        }

        // Calcular skip para paginación
        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Buscar cotizaciones
        const cotizaciones = await Cotizacion
            .find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit))
            .populate([
                { path: 'farmacia', select: 'nombre direccion telefono email' },
                { path: 'productos.producto', select: 'nombre precio presentacion' }
            ]);

        // Contar total de documentos para la paginación
        const total = await Cotizacion.countDocuments(filter);

        res.json({
            cotizaciones,
            pagination: {
                total,
                page: parseInt(page),
                pages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Error obteniendo cotizaciones:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

// Obtener detalle de una cotización específica
const { generarPDFCotizacion } = require('../utils/pdfGenerator');

router.get('/:id', [
    auth,
    authorize('cliente', 'farmacia', 'admin')
], async (req, res) => {
    try {
        console.log('Usuario autenticado:', {
            id: req.user._id,
            tipo: req.user.tipoUsuario
        });
        const cotizacion = await Cotizacion.findById(req.params.id)
            .populate([
                { 
                    path: 'farmacia',
                    select: 'nombre direccion telefono email horario configuracion'
                },
                { 
                    path: 'cliente',
                    select: 'nombre email telefono'
                },
                {
                    path: 'productos.producto',
                    select: 'nombre precio presentacion descripcion laboratorio'
                }
            ]);

        if (!cotizacion) {
            return res.status(404).json({ message: 'Cotización no encontrada' });
        }

        // Verificar permisos
        const userIsOwner = req.user._id.toString() === cotizacion.cliente._id.toString();
        const userIsPharmacy = req.user._id.toString() === cotizacion.farmacia.propietario?.toString();
        const userIsAdmin = req.user.tipoUsuario === 'admin';

        if (!userIsOwner && !userIsPharmacy && !userIsAdmin) {
            return res.status(403).json({ message: 'No tienes permiso para ver esta cotización' });
        }

        // Si la cotización está pendiente, verificar si debe marcarse como expirada
        if (cotizacion.estado === 'pendiente' && cotizacion.fechaExpiracion) {
            if (new Date() > new Date(cotizacion.fechaExpiracion)) {
                cotizacion.estado = 'expirada';
                await cotizacion.save();
            }
        }

        // Verificar si se solicita formato PDF
        const format = req.query.format;
        if (format === 'pdf') {
            try {
                const pdfBuffer = await generarPDFCotizacion(cotizacion);
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename=cotizacion-${cotizacion.numeroIdentificador}.pdf`);
                return res.send(pdfBuffer);
            } catch (error) {
                console.error('Error generando PDF:', error);
                return res.status(500).json({ message: 'Error generando PDF' });
            }
        }

        // Si no se solicita PDF, devolver JSON
        res.json(cotizacion);
    } catch (error) {
        console.error('Error al obtener detalle de cotización:', error);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

module.exports = router;