const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  nombre: {
    type: String,
    required: [true, 'El nombre es requerido'],
    trim: true,
    maxlength: [50, 'El nombre no puede exceder 50 caracteres']
  },
  email: {
    type: String,
    required: [true, 'El email es requerido'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Email inválido']
  },
  password: {
    type: String,
    required: [true, 'La contraseña es requerida'],
    minlength: [6, 'La contraseña debe tener al menos 6 caracteres']
  },
  telefono: {
    type: String,
    required: [true, 'El teléfono es requerido'],
    match: [/^\d{8,15}$/, 'Teléfono inválido']
  },
  direccion: {
    calle: String,
    ciudad: String,
    departamento: String,
    codigoPostal: String,
    coordenadas: {
      lat: Number,
      lng: Number
    }
  },
  tipoUsuario: {
    type: String,
    enum: ['cliente', 'farmacia', 'admin'],
    default: 'cliente'
  },
  estado: {
    type: String,
    enum: ['activo', 'inactivo', 'suspendido'],
    default: 'activo'
  },
  verificado: {
    type: Boolean,
    default: false
  },
  tokenVerificacion: String,
  resetPasswordToken: String,
  resetPasswordExpires: Date,
  ultimoAcceso: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Índices para optimizar búsquedas
userSchema.index({ email: 1 });
userSchema.index({ tipoUsuario: 1 });
userSchema.index({ estado: 1 });

// Método para ocultar contraseña en JSON
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.password;
  delete user.tokenVerificacion;
  delete user.resetPasswordToken;
  return user;
};

module.exports = mongoose.model('Usuario', userSchema);
