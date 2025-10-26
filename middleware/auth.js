const jwt = require('jsonwebtoken');

const auth = (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'Acceso denegado. Token no proporcionado.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret');
    
    // Asegurarnos de que el token decodificado tenga la información necesaria
    if (!decoded._id || !decoded.timestamp) {
      return res.status(401).json({ message: 'Token inválido o mal formado' });
    }

    // Verificar si el token fue generado hace más de 7 días
    const tokenAge = (Date.now() - decoded.timestamp) / (1000 * 60 * 60 * 24); // en días
    if (tokenAge > 7) {
      return res.status(401).json({ 
        message: 'Token expirado',
        expired: true 
      });
    }

    req.user = {
      _id: decoded._id,
      tipoUsuario: decoded.tipoUsuario,
      tokenTimestamp: decoded.timestamp,
      farmaciaId: decoded.farmaciaId // Incluir el ID de la farmacia si existe
    };
    
    next();
  } catch (error) {
    console.error('Error de autenticación:', error);
    res.status(401).json({ message: 'Token inválido o expirado' });
  }
};

// Middleware para verificar roles específicos
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Usuario no autenticado' });
    }

    // Si roles es un array, aplanarlo
    const allowedRoles = roles.flat();
    
    if (!allowedRoles.includes(req.user.tipoUsuario)) {
      return res.status(403).json({ 
        message: 'Acceso denegado. Permisos insuficientes.',
        userRole: req.user.tipoUsuario,
        requiredRoles: allowedRoles
      });
    }

    next();
  };
};

module.exports = { auth, authorize };
