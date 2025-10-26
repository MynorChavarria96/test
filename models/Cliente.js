const mongoose = require('mongoose');

const clienteSchema = new mongoose.Schema({
  nit: {
    type: String,
    required: true,
    trim: true
  },
  nombre: {
    type: String,
    required: true,
    trim: true
  },
  telefono: {
    type: String,
    trim: true
  },
  direccion: {
    type: String,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Índice compuesto único para NIT
clienteSchema.index({ nit: 1 }, { unique: true });

// Middleware para actualizar updatedAt
clienteSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

const Cliente = mongoose.model('Cliente', clienteSchema);

module.exports = Cliente;