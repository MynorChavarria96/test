const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const cloudinary = require('../config/cloudinary');
const Producto = require('../models/Producto');
const Farmacia = require('../models/Farmacia');

// Búsqueda pública de productos
const buscarProductos = async (req, res) => {
  try {
    const { q, categoria, requiereReceta, farmaciaId, page = 1, limit = 10 } = req.query;

    // Construir la consulta base para productos activos
    const query = {
      estado: 'activo'
    };

    // Agregar búsqueda por texto si se proporciona
    if (q && q.trim()) {
      query.$or = [
        { nombre: { $regex: q, $options: 'i' } },
        { descripcion: { $regex: q, $options: 'i' } },
        { principioActivo: { $regex: q, $options: 'i' } },
        { laboratorio: { $regex: q, $options: 'i' } }
      ];
    }

    // Agregar filtros adicionales
    if (categoria) {
      query.categoria = categoria;
    }

    if (requiereReceta) {
      query.requiereReceta = requiereReceta === 'true';
    }

    if (farmaciaId) {
      query.farmacia = farmaciaId;
    }

    // Calcular skip para paginación
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Obtener total de documentos para paginación
    const total = await Producto.countDocuments(query);

    // Obtener productos con paginación
    const productos = await Producto.find(query)
      .select('nombre descripcion precio imagen requiereReceta farmacia laboratorio principioActivo concentracion formaFarmaceutica categoria stock esFarmaciaProduct disponibleEn')
      .populate({
        path: 'farmacia',
        select: 'nombre direccion coordenadas',
        model: 'Farmacia'
      })
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ nombre: 1 });

    res.json({
      success: true,
      productos: productos,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit))
    });
  } catch (error) {
    console.error('Error en la búsqueda de productos:', error);
    res.status(500).json({
      success: false,
      message: 'Error al buscar productos'
    });
  }
};

// Búsqueda simple de productos
const buscarProductosSimple = async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || q.trim().length < 2) {
      return res.json({ productos: [] });
    }

    const productos = await Producto.find({
      estado: 'activo',
      $or: [
        { nombre: { $regex: q, $options: 'i' } },
        { principioActivo: { $regex: q, $options: 'i' } },
        { laboratorio: { $regex: q, $options: 'i' } }
      ]
    })
    .select('nombre principioActivo laboratorio categoria')
    .limit(10);

    res.json({ productos });
  } catch (error) {
    console.error('Error en búsqueda simple:', error);
    res.status(500).json({ message: 'Error en la búsqueda' });
  }
};

// Obtener categorías de productos
const obtenerCategorias = async (req, res) => {
  try {
    const categorias = await Producto.distinct('categoria', { estado: 'activo' });
    res.json({ categorias: categorias.filter(cat => cat && cat.trim()) });
  } catch (error) {
    console.error('Error al obtener categorías:', error);
    res.status(500).json({ message: 'Error al obtener categorías' });
  }
};

// Obtener detalle de producto
const obtenerDetalleProducto = async (req, res) => {
  try {
    const producto = await Producto.findById(req.params.id)
      .populate('farmacia', 'nombre direccion telefono horarios');
    
    if (!producto) {
      return res.status(404).json({ message: 'Producto no encontrado' });
    }

    res.json(producto);
  } catch (error) {
    console.error('Error al obtener producto:', error);
    res.status(500).json({ message: 'Error al obtener el producto' });
  }
};

// Crear producto (farmacia)
const crearProducto = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    // Verificar que el usuario sea tipo farmacia
    if (req.user.tipoUsuario !== 'farmacia') {
      return res.status(403).json({ 
        message: 'Solo los usuarios tipo farmacia pueden crear productos'
      });
    }

    // Buscar la farmacia asociada al usuario
    const farmacia = await Farmacia.findOne({ propietario: req.user._id });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    // Preparar datos del producto
    const productoData = {
      nombre: req.body.nombre,
      descripcion: req.body.descripcion,
      categoria: req.body.categoria,
      laboratorio: req.body.laboratorio,
      presentacion: req.body.presentacion,
      precio: parseFloat(req.body.precioVenta),
      stock: parseInt(req.body.stock),
      stockMinimo: parseInt(req.body.stockMinimo) || 0,
      requiereReceta: req.body.requiereReceta === 'true',
      principioActivo: req.body.principioActivo,
      concentracion: req.body.concentracion,
      formaFarmaceutica: req.body.formaFarmaceutica,
      via: req.body.via,
      farmacia: farmacia._id,
      estado: 'activo'
    };

    // Si hay imagen, subirla a Cloudinary
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'productos',
      });
      productoData.imagen = result.secure_url;
      productoData.imagenId = result.public_id;
    }

    // Crear el producto
    const producto = new Producto(productoData);
    await producto.save();

    // Poblar los datos de la farmacia en la respuesta
    await producto.populate('farmacia', 'nombre direccion');

    res.status(201).json({
      message: 'Producto creado exitosamente',
      producto
    });
  } catch (error) {
    console.error('Error al crear producto:', error);
    res.status(500).json({ 
      message: 'Error al crear el producto',
      error: error.message 
    });
  }
};

// Actualizar producto (farmacia)
const actualizarProducto = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    // Verificar que el usuario sea tipo farmacia
    if (req.user.tipoUsuario !== 'farmacia') {
      return res.status(403).json({ 
        message: 'Solo los usuarios tipo farmacia pueden actualizar productos'
      });
    }

    // Buscar la farmacia asociada al usuario
    const farmacia = await Farmacia.findOne({ propietario: req.user._id });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    // Buscar el producto y verificar que pertenezca a la farmacia
    const producto = await Producto.findOne({ 
      _id: req.params.id,
      farmacia: farmacia._id 
    });

    if (!producto) {
      return res.status(404).json({ message: 'Producto no encontrado o no pertenece a esta farmacia' });
    }

    // Preparar datos de actualización
    const updateData = {
      nombre: req.body.nombre,
      descripcion: req.body.descripcion,
      categoria: req.body.categoria,
      laboratorio: req.body.laboratorio,
      presentacion: req.body.presentacion,
      precio: parseFloat(req.body.precioVenta),
      stock: parseInt(req.body.stock),
      stockMinimo: parseInt(req.body.stockMinimo) || 0,
      requiereReceta: req.body.requiereReceta,
      principioActivo: req.body.principioActivo,
      concentracion: req.body.concentracion,
      formaFarmaceutica: req.body.formaFarmaceutica,
      via: req.body.via
    };

    // Si hay una imagen nueva
    if (req.file) {
      // Si el producto ya tiene una imagen, eliminarla de Cloudinary
      if (producto.imagenId) {
        await cloudinary.uploader.destroy(producto.imagenId);
      }

      // Subir la nueva imagen
      const result = await cloudinary.uploader.upload(req.file.path, {
        folder: 'productos',
      });
      updateData.imagen = result.secure_url;
      updateData.imagenId = result.public_id;
    }

    // Actualizar el producto
    const productoActualizado = await Producto.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    );

    res.json(productoActualizado);
  } catch (error) {
    console.error('Error al actualizar producto:', error);
    res.status(500).json({ 
      message: 'Error al actualizar el producto',
      error: error.message 
    });
  }
};

// Obtener productos de la farmacia
const obtenerMisProductos = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    // Verificar que el usuario sea tipo farmacia
    if (req.user.tipoUsuario !== 'farmacia') {
      return res.status(403).json({ 
        message: 'Solo los usuarios tipo farmacia pueden acceder a esta ruta'
      });
    }

    // Buscar la farmacia asociada al usuario
    const farmacia = await Farmacia.findOne({ propietario: req.user._id });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    const { 
      page = 1, 
      limit = 10, 
      search, 
      categoria, 
      sortBy = 'nombre', 
      order = 'asc' 
    } = req.query;

    // Construir filtros
    const filtros = {
      farmacia: farmacia._id,
      estado: 'activo'
    };

    if (search && search.trim()) {
      filtros.$or = [
        { nombre: { $regex: search, $options: 'i' } },
        { descripcion: { $regex: search, $options: 'i' } },
        { principioActivo: { $regex: search, $options: 'i' } }
      ];
    }

    if (categoria && categoria.trim()) {
      filtros.categoria = categoria;
    }

    // Configurar ordenamiento
    const sortOptions = {};
    sortOptions[sortBy] = order === 'desc' ? -1 : 1;

    // Calcular skip para paginación
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Obtener productos con paginación
    const productos = await Producto.find(filtros)
      .sort(sortOptions)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('farmacia', 'nombre');

    // Obtener total para paginación
    const total = await Producto.countDocuments(filtros);

    res.json({
      productos,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error al obtener productos de farmacia:', error);
    res.status(500).json({ 
      message: 'Error al obtener productos de la farmacia',
      error: error.message 
    });
  }
};

// Actualizar inventario
const actualizarInventario = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const farmacia = await Farmacia.findOne({ propietario: req.user.userId });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    const producto = await Producto.findOne({
      _id: req.params.id,
      farmacia: farmacia._id
    });

    if (!producto) {
      return res.status(404).json({ message: 'Producto no encontrado' });
    }

    const { stock, stockMinimo } = req.body;
    
    producto.stock = parseInt(stock);
    if (stockMinimo !== undefined) {
      producto.stockMinimo = parseInt(stockMinimo);
    }

    await producto.save();

    res.json({
      success: true,
      message: 'Inventario actualizado exitosamente',
      producto
    });
  } catch (error) {
    console.error('Error al actualizar inventario:', error);
    res.status(500).json({
      success: false,
      message: 'Error al actualizar el inventario',
      error: error.message
    });
  }
};

// Obtener inventario de la farmacia
const obtenerInventario = async (req, res) => {
  try {
    const farmacia = await Farmacia.findOne({ propietario: req.user.userId });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    const { page = 1, limit = 20, search, categoria, stockBajo } = req.query;
    const query = { farmacia: farmacia._id };

    if (search) {
      query.$or = [
        { nombre: { $regex: search, $options: 'i' } },
        { principioActivo: { $regex: search, $options: 'i' } }
      ];
    }

    if (categoria) {
      query.categoria = categoria;
    }

    if (stockBajo === 'true') {
      query.$expr = { $lte: ['$stock', '$stockMinimo'] };
    }

    const productos = await Producto.find(query)
      .select('nombre stock stockMinimo precio categoria')
      .sort({ nombre: 1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Producto.countDocuments(query);

    res.json({
      success: true,
      productos,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error al obtener inventario:', error);
    res.status(500).json({
      success: false,
      message: 'Error al obtener el inventario'
    });
  }
};

// Eliminar producto (farmacia)
const eliminarProducto = async (req, res) => {
  try {
    // Verificar que el usuario sea tipo farmacia
    if (req.user.tipoUsuario !== 'farmacia') {
      return res.status(403).json({ 
        message: 'Solo los usuarios tipo farmacia pueden eliminar productos'
      });
    }

    // Buscar la farmacia asociada al usuario
    const farmacia = await Farmacia.findOne({ propietario: req.user._id });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    // Buscar el producto y verificar que pertenezca a la farmacia
    const producto = await Producto.findOne({ 
      _id: req.params.id,
      farmacia: farmacia._id 
    });

    if (!producto) {
      return res.status(404).json({ message: 'Producto no encontrado o no pertenece a esta farmacia' });
    }

    // Eliminar imagen de Cloudinary si existe
    if (producto.imagenId) {
      try {
        await cloudinary.uploader.destroy(producto.imagenId);
      } catch (error) {
        console.error('Error eliminando imagen de Cloudinary:', error);
      }
    }

    // Eliminar el producto de la base de datos
    await Producto.findByIdAndDelete(req.params.id);

    res.json({ 
      message: 'Producto eliminado exitosamente'
    });
  } catch (error) {
    console.error('Error al eliminar producto:', error);
    res.status(500).json({ 
      message: 'Error al eliminar el producto',
      error: error.message 
    });
  }
};

// Búsqueda de productos para farmacia
const buscarProductosFarmacia = async (req, res) => {
  try {
    const { q } = req.query;
    const farmaciaId = req.user.farmaciaId;

    if (!farmaciaId) {
      return res.status(400).json({ message: 'ID de farmacia requerido' });
    }

    if (!q || q.trim().length < 2) {
      return res.json({ productos: [] });
    }

    const productos = await Producto.find({
      farmacia: farmaciaId,
      estado: 'activo',
      $or: [
        { nombre: { $regex: q, $options: 'i' } },
        { principioActivo: { $regex: q, $options: 'i' } },
        { laboratorio: { $regex: q, $options: 'i' } }
      ]
    })
    .select('nombre precio stock principioActivo laboratorio categoria')
    .limit(20);

    res.json({ productos });
  } catch (error) {
    console.error('Error en búsqueda de productos para farmacia:', error);
    res.status(500).json({ message: 'Error en la búsqueda' });
  }
};

module.exports = {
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
};