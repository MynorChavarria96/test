const Compra = require('../models/Compra');
const Producto = require('../models/Producto');

// Crear nueva compra
const crearCompra = async (req, res) => {
  try {
    const {
      numeroFactura,
      proveedor,
      productos,
      subtotal,
      impuestos,
      total,
      notas
    } = req.body;

    // Verificar que no exista una factura con el mismo número
    const facturaExistente = await Compra.findOne({ numeroFactura });
    if (facturaExistente) {
      return res.status(400).json({
        success: false,
        message: 'Ya existe una factura con este número'
      });
    }

    // Validar que los totales sean números válidos
    if (isNaN(subtotal) || isNaN(impuestos) || isNaN(total)) {
      return res.status(400).json({
        success: false,
        message: 'Los valores de subtotal, impuestos y total deben ser números válidos'
      });
    }

    console.log('Datos recibidos:', {
      numeroFactura,
      proveedor,
      productos,
      subtotal: Number(subtotal),
      impuestos: Number(impuestos),
      total: Number(total)
    });

    // Crear la nueva compra
    const compra = new Compra({
      numeroFactura,
      proveedor,
      farmacia: req.user.farmaciaId,
      productos: productos.map(item => ({
        producto: item.producto,
        cantidad: Number(item.cantidad),
        precioUnitario: Number(item.precioUnitario),
        subtotal: Number(item.cantidad) * Number(item.precioUnitario)
      })),
      subtotal: Number(subtotal),
      impuestos: Number(impuestos),
      total: Number(total),
      notas
    });

    await compra.save();

    // Poblar los datos del producto para la respuesta
    const compraPopulada = await Compra.findById(compra._id)
      .populate('productos.producto', 'nombre precio presentacion');

    res.status(201).json({
      success: true,
      message: 'Compra registrada exitosamente',
      data: compraPopulada
    });

  } catch (error) {
    console.error('Error al registrar compra:', error);
    res.status(500).json({
      success: false,
      message: 'Error al registrar la compra',
      error: error.message
    });
  }
};

// Obtener reporte de compras de la farmacia
const obtenerReporteCompras = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const query = { farmacia: req.user.farmaciaId };

    // Aplicar filtro de fechas si se proporcionan
    if (startDate || endDate) {
      query.fecha = {};
      if (startDate) query.fecha.$gte = new Date(startDate);
      if (endDate) query.fecha.$lte = new Date(endDate);
    }

    const compras = await Compra.find(query)
      .populate('proveedor', 'nombre nit')
      .populate('productos.producto', 'nombre precio presentacion')
      .sort({ fechaCompra: -1 });

    console.log('Primera compra:', JSON.stringify(compras[0], null, 2));
    console.log('Productos de la primera compra:', JSON.stringify(compras[0]?.productos, null, 2));

    // Calcular estadísticas
    const stats = {
      totalCompras: compras.length,
      montoTotal: compras.reduce((sum, compra) => sum + compra.total, 0),
      promedioCompra: compras.length > 0 ? 
        compras.reduce((sum, compra) => sum + compra.total, 0) / compras.length : 0,
      impuestosPagados: compras.reduce((sum, compra) => sum + (compra.impuestos || 0), 0)
    };

    res.json({
      success: true,
      data: {
        compras,
        stats
      }
    });

  } catch (error) {
    console.error('Error al generar reporte de compras:', error);
    res.status(500).json({
      success: false,
      message: 'Error al generar el reporte de compras',
      error: error.message
    });
  }
};

// Obtener compras de la farmacia
const obtenerCompras = async (req, res) => {
  try {
    const { page = 1, limit = 10, startDate, endDate } = req.query;
    const query = { farmacia: req.user.farmaciaId };

    // Aplicar filtro de fechas si se proporcionan
    if (startDate || endDate) {
      query.fecha = {};
      if (startDate) query.fecha.$gte = new Date(startDate);
      if (endDate) query.fecha.$lte = new Date(endDate);
    }

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: { fechaCompra: -1 },
      populate: [
        {
          path: 'productos.producto',
          select: 'nombre precio presentacion'
        }
      ]
    };

    const compras = await Compra.find(query)
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ fechaCompra: -1 })
      .populate('productos.producto', 'nombre precio presentacion');

    const total = await Compra.countDocuments(query);

    res.json({
      success: true,
      data: {
        compras,
        pagination: {
          total,
          pages: Math.ceil(total / limit),
          page: parseInt(page),
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Error al obtener compras:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener las compras',
      error: error.message
    });
  }
};

// Obtener detalle de una compra
const obtenerDetalleCompra = async (req, res) => {
  try {
    const compra = await Compra.findOne({
      _id: req.params.id,
      farmacia: req.user.farmaciaId
    }).populate('productos.producto', 'nombre precio presentacion');

    if (!compra) {
      return res.status(404).json({
        success: false,
        message: 'Compra no encontrada'
      });
    }

    res.json({
      success: true,
      data: compra
    });

  } catch (error) {
    console.error('Error al obtener detalle de compra:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener el detalle de la compra',
      error: error.message
    });
  }
};

module.exports = {
  crearCompra,
  obtenerReporteCompras,
  obtenerCompras,
  obtenerDetalleCompra
};