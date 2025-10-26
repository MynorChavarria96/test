const Farmacia = require('../models/Farmacia');
const { validationResult } = require('express-validator');

// Obtener todas las farmacias (para mostrar en mapa general)
const obtenerFarmacias = async (req, res) => {
  try {
    const farmacias = await Farmacia.find({ 
      estado: 'activa', 
      verificada: true 
    }).populate('propietario', 'nombre email telefono');

    res.json(farmacias);
  } catch (error) {
    console.error('Error al obtener farmacias:', error);
    res.status(500).json({ 
      message: 'Error interno del servidor',
      error: error.message 
    });
  }
};

// Obtener farmacias cercanas (para mostrar en mapa)
const obtenerFarmaciasCercanas = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { lat, lng, radius = 10 } = req.query;
    
    // Convertir radio de km a metros
    const radiusInMeters = parseFloat(radius) * 1000;

    const farmaciascercanas = await Farmacia.aggregate([
      {
        $geoNear: {
          near: {
            type: "Point",
            coordinates: [parseFloat(lng), parseFloat(lat)]
          },
          distanceField: "distancia",
          maxDistance: radiusInMeters,
          spherical: true,
          query: { 
            estado: 'activa', 
            verificada: true 
          }
        }
      },
      {
        $lookup: {
          from: 'usuarios',
          localField: 'propietario',
          foreignField: '_id',
          as: 'propietarioInfo'
        }
      },
      {
        $project: {
          nombre: 1,
          direccion: 1,
          telefono: 1,
          horarios: 1,
          servicios: 1,
          calificacion: 1,
          distancia: { $round: [{ $divide: ["$distancia", 1000] }, 2] }, // Convertir a km
          configuracion: {
            aceptaCotizaciones: 1,
            metodosPago: 1
          }
        }
      }
    ]);

    res.json({
      farmacias: farmaciascercanas,
      total: farmaciascercanas.length,
      radioConsultado: radius
    });
  } catch (error) {
    console.error('Error obteniendo farmacias cercanas:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Obtener detalles de una farmacia específica
const obtenerDetalleFarmacia = async (req, res) => {
  try {
    const farmacia = await Farmacia.findById(req.params.id)
      .populate('propietario', 'nombre email telefono')
      .select('-licencia -configuracion.radioBusqueda'); // Ocultar datos sensibles

    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    if (farmacia.estado !== 'activa' || !farmacia.verificada) {
      return res.status(404).json({ message: 'Farmacia no disponible' });
    }

    res.json(farmacia);
  } catch (error) {
    console.error('Error obteniendo farmacia:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Actualizar perfil de farmacia (solo propietario)
const actualizarPerfilFarmacia = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const farmacia = await Farmacia.findOne({ propietario: req.user.userId });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    // Actualizar solo campos permitidos
    const camposPermitidos = ['nombre', 'telefono', 'direccion', 'horarios', 'servicios'];
    camposPermitidos.forEach(campo => {
      if (req.body[campo] !== undefined) {
        farmacia[campo] = req.body[campo];
      }
    });

    await farmacia.save();

    res.json({
      message: 'Perfil actualizado exitosamente',
      farmacia
    });
  } catch (error) {
    console.error('Error actualizando farmacia:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Obtener estadísticas de la farmacia (solo propietario)
const obtenerEstadisticasFarmacia = async (req, res) => {
  try {
    const farmacia = await Farmacia.findOne({ propietario: req.user.userId });
    if (!farmacia) {
      return res.status(404).json({ message: 'Farmacia no encontrada' });
    }

    // Aquí puedes agregar lógica para obtener estadísticas
    // como número de cotizaciones, ventas, productos, etc.
    
    const stats = {
      estado: farmacia.estado,
      verificada: farmacia.verificada,
      calificacion: farmacia.calificacion,
      totalServicios: farmacia.servicios.length,
      // Agregar más estadísticas según sea necesario
    };

    res.json(stats);
  } catch (error) {
    console.error('Error obteniendo estadísticas:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

// Buscar farmacias por nombre o ubicación
const buscarFarmacias = async (req, res) => {
  try {
    const { q, ciudad, departamento, page = 1, limit = 10 } = req.query;
    
    let filtros = { 
      estado: 'activa', 
      verificada: true 
    };

    // Agregar filtros de búsqueda
    if (q) {
      filtros.$or = [
        { nombre: { $regex: q, $options: 'i' } },
        { 'direccion.ciudad': { $regex: q, $options: 'i' } }
      ];
    }

    if (ciudad) {
      filtros['direccion.ciudad'] = { $regex: ciudad, $options: 'i' };
    }

    if (departamento) {
      filtros['direccion.departamento'] = { $regex: departamento, $options: 'i' };
    }

    const farmacias = await Farmacia.find(filtros)
      .select('nombre direccion telefono calificacion servicios')
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .sort({ calificacion: -1, nombre: 1 });

    const total = await Farmacia.countDocuments(filtros);

    res.json({
      farmacias,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error buscando farmacias:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
};

module.exports = {
  obtenerFarmacias,
  obtenerFarmaciasCercanas,
  obtenerDetalleFarmacia,
  actualizarPerfilFarmacia,
  obtenerEstadisticasFarmacia,
  buscarFarmacias
};