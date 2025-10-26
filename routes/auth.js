const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const Usuario = require('../models/Usuario');
const Farmacia = require('../models/Farmacia');
const { auth: authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Obtener perfil del usuario
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    // Obtener el usuario sin el campo password
    const usuario = await Usuario.findById(req.user._id)
      .select('-password')
      .lean();

    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    let data = { usuario };

    // Si el usuario es una farmacia, obtener también los datos de la farmacia
    if (usuario.tipoUsuario === 'farmacia') {
      const farmacia = await Farmacia.findOne({ propietario: usuario._id })
        .select('-__v')
        .lean();
      
      if (farmacia) {
        data.farmacia = farmacia;
      }
    }

    res.json(data);
  } catch (error) {
    console.error('Error al obtener perfil:', error);
    res.status(500).json({ message: 'Error al obtener el perfil del usuario' });
  }
});

// Ruta de test para verificar conectividad
router.get('/test', (req, res) => {
  res.json({ 
    message: 'Backend funcionando correctamente', 
    timestamp: new Date().toISOString(),
    port: process.env.PORT || 5000
  });
});

// Registro de cliente
router.post('/register/cliente', [
  body('nombre').trim().isLength({ min: 2 }).withMessage('El nombre debe tener al menos 2 caracteres'),
  body('email').isEmail().withMessage('Email inválido'),
  body('password').isLength({ min: 6 }).withMessage('La contraseña debe tener al menos 6 caracteres'),
  body('telefono').matches(/^\d{8,15}$/).withMessage('Teléfono inválido')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { nombre, email, password, telefono, direccion } = req.body;

    // Verificar si el usuario ya existe
    const usuarioExistente = await Usuario.findOne({ email });
    if (usuarioExistente) {
      return res.status(400).json({ message: 'El usuario ya existe' });
    }

    // Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Crear usuario
    const usuario = new Usuario({
      nombre,
      email,
      password: hashedPassword,
      telefono,
      direccion,
      tipoUsuario: 'cliente'
    });

    await usuario.save();

    // Generar token
    const token = jwt.sign(
      { _id: usuario._id, tipoUsuario: usuario.tipoUsuario },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Cliente registrado exitosamente',
      token,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        tipoUsuario: usuario.tipoUsuario
      }
    });
  } catch (error) {
    console.error('Error en registro de cliente:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

// Registro de farmacia
router.post('/register/farmacia', [
  body('usuario.nombre').trim().isLength({ min: 2 }),
  body('usuario.email').isEmail(),
  body('usuario.password').isLength({ min: 6 }),
  body('farmacia.nombre').trim().isLength({ min: 2 }),
  body('farmacia.direccion.calle').notEmpty(),
  body('farmacia.direccion.ciudad').notEmpty(),
  body('farmacia.licencia.numero').notEmpty()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { usuario: datosUsuario, farmacia: datosFarmacia } = req.body;

    // Verificar si el usuario ya existe
    const usuarioExistente = await Usuario.findOne({ email: datosUsuario.email });
    if (usuarioExistente) {
      return res.status(400).json({ message: 'El email ya está registrado' });
    }

    // Verificar licencia única
    const licenciaExistente = await Farmacia.findOne({ 'licencia.numero': datosFarmacia.licencia.numero });
    if (licenciaExistente) {
      return res.status(400).json({ message: 'La licencia ya está registrada' });
    }

    // Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(datosUsuario.password, salt);

    // Crear usuario propietario
    const usuario = new Usuario({
      ...datosUsuario,
      password: hashedPassword,
      tipoUsuario: 'farmacia'
    });

    await usuario.save();

    // Procesar coordenadas para formato GeoJSON
    let coordenadasProcesadas = null;
    
    if (datosFarmacia.direccion.coordenadas && 
        datosFarmacia.direccion.coordenadas.latitud && 
        datosFarmacia.direccion.coordenadas.longitud) {
      
      coordenadasProcesadas = {
        type: 'Point',
        coordinates: [
          parseFloat(datosFarmacia.direccion.coordenadas.longitud), // longitud primero
          parseFloat(datosFarmacia.direccion.coordenadas.latitud)   // latitud segundo
        ]
      };
    }

    // Crear objeto direccion
    const direccionData = {
      calle: datosFarmacia.direccion.calle,
      ciudad: datosFarmacia.direccion.ciudad,
      departamento: datosFarmacia.direccion.departamento,
      texto: `${datosFarmacia.direccion.calle}, ${datosFarmacia.direccion.ciudad}, ${datosFarmacia.direccion.departamento}`
    };

    // Solo agregar coordenadas si existen
    if (coordenadasProcesadas) {
      direccionData.coordenadas = coordenadasProcesadas;
    }

    // Crear farmacia
    const farmacia = new Farmacia({
      ...datosFarmacia,
      direccion: direccionData,
      propietario: usuario._id,
      email: datosUsuario.email,
      estado: 'activa',        // Activar automáticamente para demo
      verificada: true         // Verificar automáticamente para demo
    });

    await farmacia.save();

    // Generar token
    const token = jwt.sign(
      { _id: usuario._id, tipoUsuario: usuario.tipoUsuario, farmaciaId: farmacia._id },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Farmacia registrada y activada exitosamente.',
      token,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        tipoUsuario: usuario.tipoUsuario
      },
      farmacia: {
        id: farmacia._id,
        nombre: farmacia.nombre,
        estado: farmacia.estado
      }
    });
  } catch (error) {
    console.error('Error en registro de farmacia:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

// Login
router.post('/login', [
  body('email').isEmail().withMessage('Email inválido'),
  body('password').notEmpty().withMessage('La contraseña es requerida')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Buscar usuario
    const usuario = await Usuario.findOne({ email }).select('+password');
    if (!usuario) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    // Verificar contraseña
    const isMatch = await bcrypt.compare(password, usuario.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Credenciales inválidas' });
    }

    // Verificar estado del usuario
    if (usuario.estado !== 'activo') {
      return res.status(401).json({ message: 'Cuenta inactiva o suspendida' });
    }

    // Actualizar último acceso
    usuario.ultimoAcceso = new Date();
    await usuario.save();

    // Generar token
    const tokenPayload = { _id: usuario._id, tipoUsuario: usuario.tipoUsuario };
    
    // Si es farmacia, incluir ID de farmacia
    if (usuario.tipoUsuario === 'farmacia') {
      const farmacia = await Farmacia.findOne({ propietario: usuario._id });
      if (farmacia) {
        tokenPayload.farmaciaId = farmacia._id;
      }
    }

    const token = jwt.sign(
      {
        ...tokenPayload,
        iat: Math.floor(Date.now() / 1000), // Timestamp de creación
        timestamp: Date.now() // Asegura que cada token sea único
      },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '7d' } // Aumentamos el tiempo de expiración a 7 días
    );

    res.json({
      message: 'Login exitoso',
      token,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        tipoUsuario: usuario.tipoUsuario,
        verificado: usuario.verificado
      }
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

// Obtener perfil del usuario autenticado
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.user._id).select('-password');
    if (!usuario) {
      return res.status(404).json({ message: 'Usuario no encontrado' });
    }

    let datosAdicionales = {};
    
    // Si es farmacia, obtener datos de la farmacia
    if (usuario.tipoUsuario === 'farmacia') {
      const farmacia = await Farmacia.findOne({ propietario: usuario._id });
      if (farmacia) {
        datosAdicionales.farmacia = farmacia;
      }
    }

    res.json({
      usuario,
      ...datosAdicionales
    });
  } catch (error) {
    console.error('Error obteniendo perfil:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

// Logout (invalidar token - en el frontend)
router.post('/logout', authMiddleware, (req, res) => {
  res.json({ message: 'Logout exitoso' });
});

// Actualizar perfil de farmacia
router.put('/pharmacy/profile', 
  authMiddleware, 
  [
    body('farmacia.nombre').notEmpty().withMessage('El nombre de la farmacia es requerido'),
    body('farmacia.direccion.calle').notEmpty().withMessage('La dirección es requerida'),
    body('farmacia.direccion.ciudad').notEmpty().withMessage('La ciudad es requerida'),
    body('farmacia.direccion.departamento').notEmpty().withMessage('El departamento es requerido'),
    body('farmacia.telefono').notEmpty().withMessage('El teléfono es requerido'),
    body('farmacia.licencia.numero').notEmpty().withMessage('El número de licencia es requerido'),
    body('usuario.nombre').notEmpty().withMessage('El nombre del usuario es requerido'),
    body('usuario.telefono').notEmpty().withMessage('El teléfono del usuario es requerido'),
    body('usuario.email').isEmail().withMessage('Email inválido')
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          message: 'Errores de validación',
          errors: errors.array()
        });
      }

      const { farmacia: farmaciaData, usuario: usuarioData } = req.body;
      const userId = req.user._id;

      // Verificar que el usuario es de tipo farmacia
      const usuario = await Usuario.findById(userId);
      if (!usuario || usuario.tipoUsuario !== 'farmacia') {
        return res.status(403).json({
          success: false,
          message: 'Solo las farmacias pueden actualizar este perfil'
        });
      }

      // Actualizar datos del usuario
      const usuarioActualizado = await Usuario.findByIdAndUpdate(
        userId,
        {
          nombre: usuarioData.nombre,
          telefono: usuarioData.telefono,
          email: usuarioData.email
        },
        { new: true }
      );

      if (!usuarioActualizado) {
        return res.status(404).json({
          success: false,
          message: 'Usuario no encontrado'
        });
      }

      // Buscar la farmacia por propietario
      const farmacia = await Farmacia.findOne({ propietario: userId });
      
      if (!farmacia) {
        return res.status(404).json({
          success: false,
          message: 'Farmacia no encontrada'
        });
      }

      // Procesar coordenadas para formato GeoJSON
      let coordenadasProcesadas = null;
      
      if (farmaciaData.direccion.coordenadas && 
          farmaciaData.direccion.coordenadas.latitud && 
          farmaciaData.direccion.coordenadas.longitud) {
        
        coordenadasProcesadas = {
          type: 'Point',
          coordinates: [
            parseFloat(farmaciaData.direccion.coordenadas.longitud), // longitud primero
            parseFloat(farmaciaData.direccion.coordenadas.latitud)   // latitud segundo
          ]
        };
      } else {
        // Si no se envían coordenadas, mantener las existentes
        coordenadasProcesadas = farmacia.direccion.coordenadas;
      }

      // Preparar objeto direccion
      const direccionData = {
        calle: farmaciaData.direccion.calle,
        ciudad: farmaciaData.direccion.ciudad,
        departamento: farmaciaData.direccion.departamento,
        texto: `${farmaciaData.direccion.calle}, ${farmaciaData.direccion.ciudad}, ${farmaciaData.direccion.departamento}`
      };

      // Solo agregar coordenadas si existen
      if (coordenadasProcesadas) {
        direccionData.coordenadas = coordenadasProcesadas;
      }

      // Actualizar datos de la farmacia
      const farmaciaActualizada = await Farmacia.findByIdAndUpdate(
        farmacia._id,
        {
          nombre: farmaciaData.nombre,
          direccion: direccionData,
          telefono: farmaciaData.telefono,
          licencia: farmaciaData.licencia,
          horarios: farmaciaData.horarios,
          informacionAdicional: farmaciaData.informacionAdicional
        },
        { new: true }
      );

      if (!farmaciaActualizada) {
        return res.status(404).json({
          success: false,
          message: 'Farmacia no encontrada'
        });
      }

      // Buscar el usuario completo y la farmacia por separado
      const usuarioCompleto = await Usuario.findById(userId).select('-password');
      const farmaciaCompleta = await Farmacia.findOne({ propietario: userId });

      res.json({
        success: true,
        message: 'Perfil actualizado exitosamente',
        user: {
          ...usuarioCompleto.toObject(),
          farmacia: farmaciaCompleta
        }
      });

    } catch (error) {
      console.error('Error updating pharmacy profile:', error);
      res.status(500).json({
        success: false,
        message: 'Error interno del servidor'
      });
    }
  }
);

// Actualizar perfil del cliente
router.put('/client/profile', authMiddleware, async (req, res) => {
  try {
    const userId = req.user._id;
    const updateData = req.body;

    // Verificar que el usuario es de tipo cliente
    const usuario = await Usuario.findById(userId);
    if (!usuario || usuario.tipoUsuario !== 'cliente') {
      return res.status(403).json({
        success: false,
        message: 'Solo los clientes pueden actualizar este perfil'
      });
    }

    // Validar email único si se está cambiando
    if (updateData.email && updateData.email !== usuario.email) {
      const emailExists = await Usuario.findOne({ email: updateData.email });
      if (emailExists) {
        return res.status(400).json({
          success: false,
          message: 'Este email ya está registrado'
        });
      }
    }

    // Actualizar datos del usuario
    const usuarioActualizado = await Usuario.findByIdAndUpdate(
      userId,
      {
        nombre: updateData.nombre,
        telefono: updateData.telefono,
        email: updateData.email,
        direccion: {
          calle: updateData.direccion?.calle || '',
          ciudad: updateData.direccion?.ciudad || '',
          departamento: updateData.direccion?.departamento || ''
        }
      },
      { new: true, runValidators: true }
    ).select('-password');

    if (!usuarioActualizado) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    res.json({
      success: true,
      message: 'Perfil actualizado correctamente',
      usuario: usuarioActualizado
    });

  } catch (error) {
    console.error('Error actualizando perfil del cliente:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
});

// Cambiar contraseña
router.put('/change-password', authMiddleware, async (req, res) => {
  try {
    const userId = req.user._id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Contraseña actual y nueva contraseña son requeridas'
      });
    }

    // Buscar el usuario
    const usuario = await Usuario.findById(userId);
    if (!usuario) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    // Verificar contraseña actual
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, usuario.password);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña actual es incorrecta'
      });
    }

    // Validar que la nueva contraseña sea diferente
    const isSamePassword = await bcrypt.compare(newPassword, usuario.password);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: 'La nueva contraseña debe ser diferente a la actual'
      });
    }

    // Encriptar nueva contraseña
    const hashedNewPassword = await bcrypt.hash(newPassword, 12);

    // Actualizar contraseña
    await Usuario.findByIdAndUpdate(userId, {
      password: hashedNewPassword
    });

    res.json({
      success: true,
      message: 'Contraseña actualizada correctamente'
    });

  } catch (error) {
    console.error('Error cambiando contraseña:', error);
    res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
});

module.exports = router;
