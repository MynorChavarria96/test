const express = require('express');
const router = express.Router();
const { auth } = require('../middleware/auth');
const Cotizacion = require('../models/Cotizacion');

// Obtener cotizaciones de la farmacia
router.get('/pharmacy', auth, async (req, res) => {
  try {
    console.log('Buscando cotizaciones para farmacia:', req.user.farmaciaId);
    
    const cotizaciones = await Cotizacion.find({ farmacia: req.user.farmaciaId })
      .populate('cliente', 'nombre apellido email')
      .populate({
        path: 'productos.producto',
        select: 'nombre precio descripcion'
      })
      .sort({ createdAt: -1 });

    console.log(`Encontradas ${cotizaciones.length} cotizaciones`);

    res.json({
      success: true,
      data: cotizaciones
    });
  } catch (error) {
    console.error('Error al obtener cotizaciones:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener las cotizaciones',
      error: error.message
    });
  }
});

// Crear cotización
router.post('/', auth, async (req, res) => {
  try {
    console.log('Datos recibidos:', req.body);
    console.log('ID de farmacia:', req.user.farmaciaId);
    
    const newQuote = new Cotizacion({
      ...req.body,
      farmacia: req.user.farmaciaId,
      estado: 'pendiente'
    });

    await newQuote.save();
    console.log('Cotización guardada:', newQuote);

    const populatedQuote = await Cotizacion.findById(newQuote._id)
      .populate('cliente', 'nombre apellido email')
      .populate('productos.producto', 'nombre precio descripcion');

    res.status(201).json({
      success: true,
      message: 'Cotización creada exitosamente',
      data: populatedQuote
    });
  } catch (error) {
    console.error('Error al crear cotización:', error);
    res.status(500).json({
      success: false,
      message: 'Error al crear la cotización'
    });
  }
});
// Obtener cotizaciones del cliente
router.get('/my-quotations', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const query = { 
      cliente: req.user._id,
      estado: { $ne: 'cancelada' }
    };

    console.log('Buscando cotizaciones para cliente:', req.user._id);

    const [cotizaciones, total] = await Promise.all([
      Cotizacion.find(query)
        .populate('farmacia', 'nombre direccion telefono')
        .populate('productos.producto', 'nombre precio descripcion presentacion')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Cotizacion.countDocuments(query)
    ]);

    console.log(`Encontradas ${cotizaciones.length} cotizaciones para el cliente`);

    res.json({
      success: true,
      data: {
        cotizaciones,
        pagination: {
          total,
          pages: Math.ceil(total / limit),
          page,
          limit
        }
      }
    });
  } catch (error) {
    console.error('Error al obtener cotizaciones del cliente:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener las cotizaciones',
      error: error.message
    });
  }
});

module.exports = router;