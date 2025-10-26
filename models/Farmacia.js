const mongoose = require('mongoose');

const pharmacySchema = new mongoose.Schema({
  nombre: {
    type: String,
    required: [true, 'El nombre de la farmacia es requerido'],
    trim: true,
    maxlength: [100, 'El nombre no puede exceder 100 caracteres']
  },
  propietario: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  email: {
    type: String,
    required: [true, 'El email es requerido'],
    unique: true,
    lowercase: true
  },
  telefono: {
    type: String,
    required: [true, 'El teléfono es requerido']
  },
  direccion: {
    calle: {
      type: String,
      required: true
    },
    ciudad: {
      type: String,
      required: true
    },
    departamento: {
      type: String,
      required: true
    },
    codigoPostal: String,
    texto: {
      type: String,
      required: true
    }, // Dirección completa como texto
    coordenadas: {
      type: {
        type: String,
        enum: ['Point']
      },
      coordinates: {
        type: [Number],
        validate: {
          validator: function(coords) {
            return coords.length === 2 && 
                   coords[0] >= -180 && coords[0] <= 180 && // longitud
                   coords[1] >= -90 && coords[1] <= 90;     // latitud
          },
          message: 'Las coordenadas deben ser [longitud, latitud] en formato válido'
        }
      }
    }
  },
  horarios: {
    lunes: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    martes: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    miercoles: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    jueves: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    viernes: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    sabado: { apertura: String, cierre: String, cerrado: { type: Boolean, default: false } },
    domingo: { apertura: String, cierre: String, cerrado: { type: Boolean, default: true } }
  },
  licencia: {
    numero: {
      type: String,
      required: true,
      unique: true
    },
    fechaExpiracion: Date,
    autoridad: String
  },
  servicios: [{
    type: String,
    enum: ['entrega_domicilio', 'consulta_farmaceutica', 'medicamentos_controlados', 'vacunacion', 'primeros_auxilios']
  }],
  calificacion: {
    promedio: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    totalReseñas: {
      type: Number,
      default: 0
    }
  },
  estado: {
    type: String,
    enum: ['activa', 'inactiva', 'suspendida', 'pendiente_aprobacion'],
    default: 'pendiente_aprobacion'
  },
  verificada: {
    type: Boolean,
    default: false
  },
  configuracion: {
    aceptaCotizaciones: {
      type: Boolean,
      default: true
    },
    radioBusqueda: {
      type: Number,
      default: 10 // kilómetros
    },
    metodosPago: [{
      type: String,
      enum: ['efectivo', 'tarjeta_credito', 'tarjeta_debito', 'transferencia', 'cheque']
    }]
  }
}, {
  timestamps: true
});

// Índices para optimizar búsquedas geográficas
pharmacySchema.index({ "direccion.coordenadas": "2dsphere" });
pharmacySchema.index({ estado: 1 });
pharmacySchema.index({ verificada: 1 });
pharmacySchema.index({ nombre: "text" });

module.exports = mongoose.model('Farmacia', pharmacySchema);
