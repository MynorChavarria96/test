const VentaNueva = require('../models/VentaNueva');
const Cotizacion = require('../models/Cotizacion');
const Producto = require('../models/Producto');

// Reporte de Ventas
const generarReporteVentas = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const query = {
      farmacia: req.user.farmaciaId
    };

    // Solo agregar filtro de fechas si se proporcionan
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        query.createdAt.$lte = new Date(endDate);
      }
    }

    // Configurar las opciones de población
    const populateOptions = [
      { 
        path: 'cliente',
        select: 'nombre apellido email telefono datos.nombre datos.nit'
      },
      {
        path: 'productos.producto',
        select: 'nombre precio presentacion'
      }
    ];

    const ventas = await VentaNueva.find(query)
      .populate(populateOptions)
      .sort({ createdAt: -1 });

    // Calcular estadísticas
    const stats = {
      totalVentas: ventas.length,
      montoTotal: ventas.reduce((sum, venta) => sum + venta.total, 0),
      promedioVenta: 0,
      ventasPorDia: {}
    };

    stats.promedioVenta = stats.montoTotal / (stats.totalVentas || 1);

    // Agrupar ventas por día
    ventas.forEach(venta => {
      const fecha = venta.createdAt.toISOString().split('T')[0];
      if (!stats.ventasPorDia[fecha]) {
        stats.ventasPorDia[fecha] = {
          total: 0,
          cantidad: 0
        };
      }
      stats.ventasPorDia[fecha].total += venta.total;
      stats.ventasPorDia[fecha].cantidad++;
    });

    res.json({
      success: true,
      data: {
        ventas,
        stats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al generar reporte de ventas',
      error: error.message
    });
  }
};

// Reporte de Cotizaciones
const generarReporteCotizaciones = async (req, res) => {
  try {
    const { startDate, endDate, status } = req.query;
    
    // Depuración
    console.log('User info:', {
      userId: req.user._id,
      farmaciaId: req.user.farmaciaId,
      tipoUsuario: req.user.tipoUsuario
    });

    // Asegurarnos de que tenemos un ID de farmacia
    if (!req.user.farmaciaId) {
      return res.status(400).json({
        success: false,
        message: 'ID de farmacia no encontrado en el token'
      });
    }

    const query = {
      farmacia: req.user.farmaciaId
    };

    // Depuración
    console.log('Query:', query);

    // Agregar filtro de estado si se proporciona
    if (status) {
      query.estado = status;
    }

    // Solo agregar filtro de fechas si se proporcionan
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        query.createdAt.$lte = new Date(endDate);
      }
    }

    // Configurar las opciones de población
    const populateOptions = [
      { 
        path: 'cliente',
        select: 'nombre apellido email telefono'
      },
      {
        path: 'items.producto',
        select: 'nombre precio presentacion'
      }
    ];

    const cotizaciones = await Cotizacion.find(query)
      .populate('cliente', 'nombre apellido email telefono')
      .populate('productos.producto', 'nombre precio presentacion')
      .sort({ createdAt: -1 });

    console.log(`Se encontraron ${cotizaciones.length} cotizaciones`);

    // Calcular estadísticas
    const stats = {
      total: cotizaciones.length,
      porEstado: {
        pendiente: cotizaciones.filter(c => c.estado === 'pendiente').length,
        confirmada: cotizaciones.filter(c => c.estado === 'confirmada').length,
        parcialmente_vendida: cotizaciones.filter(c => c.estado === 'parcialmente_vendida').length,
        vendida: cotizaciones.filter(c => c.estado === 'vendida').length,
        cancelada: cotizaciones.filter(c => c.estado === 'cancelada').length,
        expirada: cotizaciones.filter(c => c.estado === 'expirada').length
      },
      montoTotal: cotizaciones.reduce((sum, c) => sum + c.total, 0),
      descuentoTotal: cotizaciones.reduce((sum, c) => sum + c.descuentoTotal, 0),
      impuestosTotal: cotizaciones.reduce((sum, c) => sum + c.impuestos, 0)
    };

    res.json({
      success: true,
      data: {
        cotizaciones,
        stats
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al generar reporte de cotizaciones',
      error: error.message
    });
  }
};

// Reporte de Inventario
const generarReporteInventario = async (req, res) => {
  try {
    const productos = await Producto.find({ farmacia: req.user.farmaciaId })
      .sort({ stock: 1 }) // Ordenar por stock ascendente
      .select('nombre precio stock stockMinimo presentacion');

    // Calcular estadísticas
    const stats = {
      totalProductos: productos.length,
      stockBajo: productos.filter(p => p.stock <= p.stockMinimo).length,
      sinStock: productos.filter(p => p.stock === 0).length,
      valorInventario: productos.reduce((sum, prod) => sum + (prod.precio * prod.stock), 0)
    };

    // Categorizar productos por estado de stock
    const categorized = {
      sinStock: productos.filter(p => p.stock === 0),
      stockBajo: productos.filter(p => p.stock > 0 && p.stock <= p.stockMinimo),
      stockNormal: productos.filter(p => p.stock > p.stockMinimo)
    };

    res.json({
      success: true,
      data: {
        stats,
        categorized,
        productos
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error al generar reporte de inventario',
      error: error.message
    });
  }
};

module.exports = {
  generarReporteVentas,
  generarReporteCotizaciones,
  generarReporteInventario
};