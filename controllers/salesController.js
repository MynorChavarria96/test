const { validationResult } = require('express-validator');
const VentaNueva = require('../models/VentaNueva');
const Cotizacion = require('../models/Cotizacion');
const Producto = require('../models/Producto');
const Farmacia = require('../models/Farmacia');
const Usuario = require('../models/Usuario');
const Cliente = require('../models/Cliente');

// Validar NIT
const validarNIT = async (req, res) => {
  try {
    const nit = req.params.nit;
    // Aquí podrías integrar con un servicio de validación de NIT de Guatemala
    // Por ahora retornamos un formato básico
    const cliente = {
      nit: nit,
      nombre: 'CF', // Por defecto Consumidor Final
      direccion: 'Ciudad'
    };
    
    res.json({
      success: true,
      data: { cliente }
    });
  } catch (error) {
    console.error('Error validando NIT:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al validar el NIT'
    });
  }
};

// Obtener ventas de una farmacia
const obtenerVentasFarmacia = async (req, res) => {
  try {
    const populateFields = req.query.populate ? req.query.populate.split(',') : [];
    const query = { farmacia: req.user.farmaciaId };
    
    let populateOptions = [];
    if (populateFields.includes('cliente')) {
      populateOptions.push({ 
        path: 'cliente',
        select: 'nombre apellido email telefono'
      });
    }
    if (populateFields.includes('productos.producto')) {
      populateOptions.push({
        path: 'productos.producto',
        select: 'nombre precio presentacion'
      });
    }

    const ventas = await VentaNueva.find(query)
      .populate(populateOptions)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        ventas: ventas
      }
    });
  } catch (error) {
    console.error('Error al obtener ventas:', error);
    res.status(500).json({ 
      success: false,
      message: 'Error al obtener las ventas',
      error: error.message
    });
  }
};

// Crear venta desde cotización (farmacias)
const crearVentaDesdeCotizacion = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const quotationId = req.params.quotationId;
    console.log('\n=== INICIANDO PROCESO DE VENTA ===');
    console.log('ID de cotización a facturar:', quotationId);

    // Verificar cotización
    const cotizacion = await Cotizacion.findOne({
      _id: quotationId,
      farmacia: req.user.farmaciaId
    }).populate('productos.producto');

    console.log('Detalles de la cotización encontrada:');
    console.log('- ID:', cotizacion?._id);
    console.log('- Número identificador:', cotizacion?.numeroIdentificador);
    console.log('- Estado:', cotizacion?.estado);

    if (!cotizacion) {
      return res.status(404).json({
        success: false,
        message: 'Cotización no encontrada'
      });
    }

    if (cotizacion.estado !== 'confirmada') {
      return res.status(400).json({
        success: false,
        message: 'La cotización debe estar confirmada para poder facturarla'
      });
    }

    // Verificar stock disponible para todos los productos
    console.log('\n--- VERIFICACIÓN DE STOCK ---');
    for (const item of cotizacion.productos) {
      const producto = await Producto.findById(item.producto._id);
      console.log(`Producto: ${producto.nombre}`);
      console.log(`Stock disponible: ${producto.stock}`);
      console.log(`Cantidad solicitada: ${item.cantidad}`);
      
      if (producto.stock < item.cantidad) {
        return res.status(400).json({
          success: false,
          message: `Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock}, Solicitado: ${item.cantidad}`
        });
      }
    }

    // Generar número de venta único
    const ultimaVenta = await VentaNueva.findOne({ farmacia: req.user.farmaciaId })
      .sort({ numeroVenta: -1 });
    
    const numeroVenta = ultimaVenta ? ultimaVenta.numeroVenta + 1 : 1;
    console.log('Número de venta asignado:', numeroVenta);

    // Crear la venta
    const venta = new VentaNueva({
      numeroVenta: numeroVenta,
      farmacia: req.user.farmaciaId,
      cliente: cotizacion.cliente,
      productos: cotizacion.productos.map(item => ({
        producto: item.producto._id,
        cantidad: item.cantidad,
        precioUnitario: item.precioUnitario,
        descuento: item.descuento || 0,
        subtotal: item.subtotal
      })),
      subtotal: cotizacion.subtotal,
      descuentoTotal: cotizacion.descuentoTotal || 0,
      impuestos: cotizacion.impuestos || 0,
      total: cotizacion.total,
      metodoPago: req.body.metodoPago || 'efectivo',
      datos: req.body.datos || {},
      cotizacionOriginal: cotizacion._id
    });

    // Actualizar stock de productos
    console.log('\n--- ACTUALIZANDO STOCK ---');
    for (const item of cotizacion.productos) {
      const producto = await Producto.findById(item.producto._id);
      producto.stock -= item.cantidad;
      await producto.save();
      console.log(`${producto.nombre}: stock actualizado a ${producto.stock}`);
    }

    await venta.save();

    // Actualizar estado de la cotización
    cotizacion.estado = 'vendida';
    await cotizacion.save();
    console.log('Estado de cotización actualizado a: vendida');

    // Poblar los datos de la venta para la respuesta
    const ventaCompleta = await VentaNueva.findById(venta._id)
      .populate('cliente', 'nombre apellido email telefono datos')
      .populate('productos.producto', 'nombre precio presentacion');

    console.log('=== VENTA COMPLETADA EXITOSAMENTE ===\n');

    res.status(201).json({
      success: true,
      message: 'Venta registrada exitosamente',
      data: {
        venta: ventaCompleta
      }
    });

  } catch (error) {
    console.error('Error al crear venta desde cotización:', error);
    res.status(500).json({
      success: false,
      message: 'Error al procesar la venta',
      error: error.message
    });
  }
};

// Crear venta directa (sin cotización)
const crearVentaDirecta = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    console.log('\n=== INICIANDO VENTA DIRECTA ===');
    console.log('Datos recibidos:', JSON.stringify(req.body, null, 2));

    const {
      productos,
      cliente: clienteData,
      metodoPago,
      datos
    } = req.body;

    // Verificar que hay productos
    if (!productos || productos.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Debe incluir al menos un producto'
      });
    }

    // Verificar stock y calcular totales
    let subtotal = 0;
    const productosVenta = [];

    console.log('\n--- VERIFICACIÓN DE PRODUCTOS Y STOCK ---');
    for (const item of productos) {
      const producto = await Producto.findById(item.producto);
      if (!producto) {
        return res.status(404).json({
          success: false,
          message: `Producto con ID ${item.producto} no encontrado`
        });
      }

      console.log(`Producto: ${producto.nombre}`);
      console.log(`Stock disponible: ${producto.stock}`);
      console.log(`Cantidad solicitada: ${item.cantidad}`);

      if (producto.stock < item.cantidad) {
        return res.status(400).json({
          success: false,
          message: `Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock}, Solicitado: ${item.cantidad}`
        });
      }

      const precioUnitario = item.precioUnitario || producto.precio;
      const descuento = item.descuento || 0;
      const subtotalItem = (precioUnitario * item.cantidad) - descuento;
      
      productosVenta.push({
        producto: producto._id,
        cantidad: item.cantidad,
        precioUnitario: precioUnitario,
        descuento: descuento,
        subtotal: subtotalItem
      });

      subtotal += subtotalItem;
      console.log(`Subtotal del producto: ${subtotalItem}`);
    }

    // Calcular impuestos (12% IVA en Guatemala)
    const impuestos = subtotal * 0.12;
    const total = subtotal + impuestos;

    console.log(`\nSubtotal: ${subtotal}`);
    console.log(`Impuestos (12%): ${impuestos}`);
    console.log(`Total: ${total}`);

    // Crear o buscar cliente
    let cliente;
    if (clienteData && clienteData.email) {
      cliente = await Cliente.findOne({ email: clienteData.email });
      if (!cliente) {
        cliente = new Cliente(clienteData);
        await cliente.save();
        console.log('Cliente creado:', cliente.nombre);
      }
    }

    // Generar número de venta único
    const ultimaVenta = await VentaNueva.findOne({ farmacia: req.user.farmaciaId })
      .sort({ numeroVenta: -1 });
    
    const numeroVenta = ultimaVenta ? ultimaVenta.numeroVenta + 1 : 1;
    console.log('Número de venta asignado:', numeroVenta);

    // Crear la venta
    const venta = new VentaNueva({
      numeroVenta: numeroVenta,
      farmacia: req.user.farmaciaId,
      cliente: cliente ? cliente._id : null,
      productos: productosVenta,
      subtotal: subtotal,
      descuentoTotal: 0,
      impuestos: impuestos,
      total: total,
      metodoPago: metodoPago || 'efectivo',
      datos: datos || {}
    });

    // Actualizar stock de productos
    console.log('\n--- ACTUALIZANDO STOCK ---');
    for (let i = 0; i < productos.length; i++) {
      const producto = await Producto.findById(productos[i].producto);
      producto.stock -= productos[i].cantidad;
      await producto.save();
      console.log(`${producto.nombre}: stock actualizado a ${producto.stock}`);
    }

    await venta.save();

    // Poblar los datos de la venta para la respuesta
    const ventaCompleta = await VentaNueva.findById(venta._id)
      .populate('cliente', 'nombre apellido email telefono datos')
      .populate('productos.producto', 'nombre precio presentacion');

    console.log('=== VENTA DIRECTA COMPLETADA EXITOSAMENTE ===\n');

    res.status(201).json({
      success: true,
      message: 'Venta registrada exitosamente',
      data: {
        venta: ventaCompleta
      }
    });

  } catch (error) {
    console.error('Error al crear venta directa:', error);
    res.status(500).json({
      success: false,
      message: 'Error al procesar la venta',
      error: error.message
    });
  }
};

// Obtener ventas con paginación
const obtenerVentasPaginadas = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { 
      page = 1, 
      limit = 10, 
      startDate, 
      endDate, 
      metodoPago,
      numeroVenta,
      clienteNombre
    } = req.query;

    // Construir filtros
    const filtros = {
      farmacia: req.user.farmaciaId
    };

    if (startDate || endDate) {
      filtros.createdAt = {};
      if (startDate) filtros.createdAt.$gte = new Date(startDate);
      if (endDate) filtros.createdAt.$lte = new Date(endDate);
    }

    if (metodoPago) {
      filtros.metodoPago = metodoPago;
    }

    if (numeroVenta) {
      filtros.numeroVenta = parseInt(numeroVenta);
    }

    // Calcular skip para paginación
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Obtener ventas con paginación
    let query = VentaNueva.find(filtros)
      .populate('cliente', 'nombre apellido email telefono datos')
      .populate('productos.producto', 'nombre precio presentacion')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Si hay filtro por nombre de cliente, usar agregación
    if (clienteNombre) {
      const ventas = await VentaNueva.aggregate([
        { $match: filtros },
        {
          $lookup: {
            from: 'clientes',
            localField: 'cliente',
            foreignField: '_id',
            as: 'clienteInfo'
          }
        },
        {
          $match: {
            $or: [
              { 'clienteInfo.nombre': { $regex: clienteNombre, $options: 'i' } },
              { 'clienteInfo.apellido': { $regex: clienteNombre, $options: 'i' } },
              { 'datos.nombre': { $regex: clienteNombre, $options: 'i' } }
            ]
          }
        },
        { $sort: { createdAt: -1 } },
        { $skip: skip },
        { $limit: parseInt(limit) }
      ]);

      const total = ventas.length;

      return res.json({
        success: true,
        data: {
          ventas,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            totalPages: Math.ceil(total / parseInt(limit))
          }
        }
      });
    }

    const ventas = await query;
    const total = await VentaNueva.countDocuments(filtros);

    res.json({
      success: true,
      data: {
        ventas,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          totalPages: Math.ceil(total / parseInt(limit))
        }
      }
    });

  } catch (error) {
    console.error('Error al obtener ventas:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener las ventas',
      error: error.message
    });
  }
};

// Obtener venta por ID
const obtenerVentaPorId = async (req, res) => {
  try {
    const venta = await VentaNueva.findOne({
      _id: req.params.id,
      farmacia: req.user.farmaciaId
    })
    .populate('cliente', 'nombre apellido email telefono datos')
    .populate('productos.producto', 'nombre precio presentacion');

    if (!venta) {
      return res.status(404).json({
        success: false,
        message: 'Venta no encontrada'
      });
    }

    res.json({
      success: true,
      data: { venta }
    });
  } catch (error) {
    console.error('Error al obtener venta:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener la venta'
    });
  }
};

// Obtener venta por número
const obtenerVentaPorNumero = async (req, res) => {
  try {
    const venta = await VentaNueva.findOne({
      numeroVenta: parseInt(req.params.numeroVenta),
      farmacia: req.user.farmaciaId
    })
    .populate('cliente', 'nombre apellido email telefono datos')
    .populate('productos.producto', 'nombre precio presentacion');

    if (!venta) {
      return res.status(404).json({
        success: false,
        message: 'Venta no encontrada'
      });
    }

    res.json({
      success: true,
      data: { venta }
    });
  } catch (error) {
    console.error('Error al obtener venta por número:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener la venta'
    });
  }
};

// Procesar devolución de venta
const procesarDevolucion = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { motivo, productosDevueltos } = req.body;

    const venta = await VentaNueva.findOne({
      _id: req.params.id,
      farmacia: req.user.farmaciaId
    }).populate('productos.producto');

    if (!venta) {
      return res.status(404).json({
        success: false,
        message: 'Venta no encontrada'
      });
    }

    if (venta.estado === 'devuelta') {
      return res.status(400).json({
        success: false,
        message: 'Esta venta ya fue devuelta'
      });
    }

    // Procesar devolución de productos
    let montoDevuelto = 0;
    for (const devuelto of productosDevueltos) {
      const productoVenta = venta.productos.find(p => 
        p.producto._id.toString() === devuelto.productoId
      );

      if (!productoVenta) {
        return res.status(400).json({
          success: false,
          message: `Producto no encontrado en la venta`
        });
      }

      if (devuelto.cantidad > productoVenta.cantidad) {
        return res.status(400).json({
          success: false,
          message: `No se puede devolver más cantidad de la vendida`
        });
      }

      // Restaurar stock
      const producto = await Producto.findById(devuelto.productoId);
      producto.stock += devuelto.cantidad;
      await producto.save();

      // Calcular monto devuelto
      const montoProducto = (productoVenta.precioUnitario * devuelto.cantidad) - 
                           (productoVenta.descuento * (devuelto.cantidad / productoVenta.cantidad));
      montoDevuelto += montoProducto;
    }

    // Actualizar estado de la venta
    venta.estado = 'devuelta';
    venta.devolucion = {
      fecha: new Date(),
      motivo: motivo,
      productosDevueltos: productosDevueltos,
      montoDevuelto: montoDevuelto
    };

    await venta.save();

    res.json({
      success: true,
      message: 'Devolución procesada exitosamente',
      data: {
        montoDevuelto,
        venta
      }
    });

  } catch (error) {
    console.error('Error al procesar devolución:', error);
    res.status(500).json({
      success: false,
      message: 'Error al procesar la devolución',
      error: error.message
    });
  }
};

module.exports = {
  validarNIT,
  obtenerVentasFarmacia,
  crearVentaDesdeCotizacion,
  crearVentaDirecta,
  obtenerVentasPaginadas,
  obtenerVentaPorId,
  obtenerVentaPorNumero,
  procesarDevolucion
};