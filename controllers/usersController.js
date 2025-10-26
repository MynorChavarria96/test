const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const Usuario = require('../models/Usuario');
const Cotizacion = require('../models/Cotizacion');

// Obtener información de un usuario por ID
const obtenerUsuarioPorId = async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.params.id).select('-password');
    
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    res.json({
      success: true,
      data: {
        _id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        telefono: usuario.telefono,
        direccion: usuario.direccion,
        nit: usuario.nit,
        tipoUsuario: usuario.tipoUsuario
      }
    });
  } catch (error) {
    console.error('Error obteniendo usuario:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Obtener perfil del usuario
const obtenerPerfil = async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.user.userId);
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    res.json(usuario);
  } catch (error) {
    console.error('Error obteniendo perfil:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Actualizar perfil del usuario
const actualizarPerfil = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const usuario = await Usuario.findById(req.user.userId);
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    // Campos que se pueden actualizar
    const camposPermitidos = ['nombre', 'telefono', 'direccion'];
    camposPermitidos.forEach(campo => {
      if (req.body[campo] !== undefined) {
        if (campo === 'direccion' && usuario.direccion) {
          usuario.direccion = { ...usuario.direccion.toObject(), ...req.body[campo] };
        } else {
          usuario[campo] = req.body[campo];
        }
      }
    });

    await usuario.save();

    res.json({
      message: 'Perfil actualizado exitosamente',
      usuario
    });
  } catch (error) {
    console.error('Error actualizando perfil:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Cambiar contraseña
const cambiarContrasena = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { currentPassword, newPassword } = req.body;

    const usuario = await Usuario.findById(req.user.userId).select('+password');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    // Verificar contraseña actual
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, usuario.password);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({ message: 'Contraseña actual incorrecta' });
    }

    // Encriptar nueva contraseña
    const salt = await bcrypt.genSalt(10);
    usuario.password = await bcrypt.hash(newPassword, salt);

    await usuario.save();

    res.json({ message: 'Contraseña actualizada exitosamente' });
  } catch (error) {
    console.error('Error cambiando contraseña:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Obtener historial de cotizaciones del usuario (solo clientes)
const obtenerHistorialCotizaciones = async (req, res) => {
  try {
    const { page = 1, limit = 10, estado } = req.query;

    let filtros = { cliente: req.user.userId };
    
    if (estado) {
      filtros.estado = estado;
    }

    const cotizaciones = await Cotizacion.find(filtros)
      .populate('farmacia', 'nombre direccion telefono calificacion')
      .populate('productos.producto', 'nombre presentacion imagenes')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Cotizacion.countDocuments(filtros);

    // Actualizar cotizaciones expiradas
    const cotizacionesActualizadas = await Promise.all(
      cotizaciones.map(async (cot) => {
        if (cot.estaExpirada() && cot.estado === 'pendiente') {
          cot.estado = 'expirada';
          await cot.save();
        }
        return cot;
      })
    );

    res.json({
      cotizaciones: cotizacionesActualizadas,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error obteniendo historial:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Obtener estadísticas del usuario (solo clientes)
const obtenerEstadisticasUsuario = async (req, res) => {
  try {
    const stats = await Cotizacion.aggregate([
      { $match: { cliente: req.user.userId } },
      {
        $group: {
          _id: '$estado',
          count: { $sum: 1 },
          totalMonto: { $sum: '$total' }
        }
      }
    ]);

    const resumen = {
      totalCotizaciones: 0,
      montoTotal: 0,
      porEstado: {}
    };

    stats.forEach(stat => {
      resumen.totalCotizaciones += stat.count;
      resumen.montoTotal += stat.totalMonto;
      resumen.porEstado[stat._id] = {
        count: stat.count,
        monto: stat.totalMonto
      };
    });

    // Obtener farmacias favoritas (más cotizaciones)
    const farmaciasFavoritas = await Cotizacion.aggregate([
      { $match: { cliente: req.user.userId } },
      {
        $group: {
          _id: '$farmacia',
          cotizaciones: { $sum: 1 },
          montoTotal: { $sum: '$total' }
        }
      },
      { $sort: { cotizaciones: -1 } },
      { $limit: 3 },
      {
        $lookup: {
          from: 'farmacias',
          localField: '_id',
          foreignField: '_id',
          as: 'farmaciaInfo'
        }
      },
      {
        $project: {
          cotizaciones: 1,
          montoTotal: 1,
          farmacia: { $arrayElemAt: ['$farmaciaInfo', 0] }
        }
      }
    ]);

    res.json({
      resumen,
      farmaciasFavoritas
    });
  } catch (error) {
    console.error('Error obteniendo estadísticas:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Eliminar cuenta (marcar como inactiva)
const eliminarCuenta = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { password } = req.body;

    const usuario = await Usuario.findById(req.user.userId).select('+password');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    // Verificar contraseña
    const isPasswordValid = await bcrypt.compare(password, usuario.password);
    if (!isPasswordValid) {
      return res.status(400).json({ message: 'Contraseña incorrecta' });
    }

    // Marcar como inactivo en lugar de eliminar
    usuario.estado = 'inactivo';
    usuario.email = `deleted_${Date.now()}_${usuario.email}`; // Para liberar el email
    await usuario.save();

    res.json({ 
      message: 'Cuenta eliminada exitosamente. Lamentamos verte partir.' 
    });
  } catch (error) {
    console.error('Error eliminando cuenta:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Buscar usuarios (solo para admin)
const buscarUsuarios = async (req, res) => {
  try {
    const { q, tipoUsuario, estado, page = 1, limit = 20 } = req.query;

    let filtros = {};

    if (q) {
      filtros.$or = [
        { nombre: { $regex: q, $options: 'i' } },
        { email: { $regex: q, $options: 'i' } }
      ];
    }

    if (tipoUsuario) {
      filtros.tipoUsuario = tipoUsuario;
    }

    if (estado) {
      filtros.estado = estado;
    }

    const usuarios = await Usuario.find(filtros)
      .select('-password -tokenVerificacion -resetPasswordToken')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Usuario.countDocuments(filtros);

    res.json({
      usuarios,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error buscando usuarios:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

module.exports = {
  obtenerUsuarioPorId,
  obtenerPerfil,
  actualizarPerfil,
  cambiarContrasena,
  obtenerHistorialCotizaciones,
  obtenerEstadisticasUsuario,
  eliminarCuenta,
  buscarUsuarios
};