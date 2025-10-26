const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  nombre: {
    type: String,
    required: [true, 'El nombre del producto es requerido'],
    trim: true,
    maxlength: [200, 'El nombre no puede exceder 200 caracteres']
  },
  descripcion: {
    type: String,
    maxlength: [1000, 'La descripción no puede exceder 1000 caracteres']
  },
  categoria: {
    type: String,
    required: true,
    enum: [
      'medicamentos_receta',
      'medicamentos_libres',
      'vitaminas_suplementos',
      'cuidado_personal',
      'primeros_auxilios',
      'bebes_ninos',
      'equipos_medicos',
      'cosmeticos',
      'otros'
    ]
  },
  // subcategoria: String,
  
  // Información del laboratorio
  laboratorio: {
    type: String,
    trim: true
  },
  
  // Códigos de identificación
  codigoBarras: {
    type: String,
    sparse: true,
    trim: true
  },
  // registroSanitario: {
  //   numero: String,
  //   fechaVencimiento: Date
  // },
  
  // Información farmacéutica
  principioActivo: {
    type: String,
    trim: true
  },
  concentracion: {
    type: String,
    trim: true
  },
  formaFarmaceutica: {
    type: String,
    enum: ['tabletas', 'capsulas', 'jarabe', 'suspension', 'crema', 'gel', 'gotas', 'inyectable', 'supositorio', 'aerosol', 'parche', 'otros'],
    trim: true
  },
  via: {
    type: String,
    enum: ['oral', 'topica', 'intravenosa', 'intramuscular', 'subcutanea', 'nasal', 'oftálmica', 'óptica', 'rectal', 'vaginal', 'inhalatoria', 'otros'],
    trim: true
  },
  // contenido: String, // ej: "30 tabletas", "120ml", "50g"
  presentacion: {
    type: String,
    trim: true,
    maxlength: [200, 'La presentación no puede exceder 200 caracteres']
  },
  
  // Regulaciones
  requiereReceta: {
    type: Boolean,
    default: false
  },
  // controlado: {
  //   type: Boolean,
  //   default: false
  // },
  
  // // Información médica
  // contraindicaciones: [String],
  // efectosSecundarios: [String],
  // dosificacion: String,
  // condicionesAlmacenamiento: String,
  
  // Imagen del producto
  imagen: {
    type: String, // URL de Cloudinary
    default: null
  },
  
  // Información de inventario y precios
  precio: {
    type: Number,
    required: [true, 'El precio es requerido'],
    min: [0, 'El precio no puede ser negativo']
  },
  stock: {
    type: Number,
    required: [true, 'El stock es requerido'],
    min: [0, 'El stock no puede ser negativo']
  },
  stockMinimo: {
    type: Number,
    default: 0,
    min: [0, 'El stock mínimo no puede ser negativo']
  },
  
  // Estado del producto
  estado: {
    type: String,
    enum: ['activo', 'inactivo', 'descontinuado'],
    default: 'activo'
  },
  


  reservas: [{
    cotizacionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cotizacion',
      required: true
    },
    cantidad: {
      type: Number,
      required: true,
      min: 1
    },
    fechaExpiracion: {
      type: Date,
      required: true
    }
  }],
  
  // // Tags para búsquedas
  // tags: [String],
  
  // NUEVO: Información para productos creados por farmacias
  farmacia: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Farmacia',
    required: function() {
      return this.esFarmaciaProduct;
    }
  },
  precio: {
    type: Number,
    min: 0,
    required: function() {
      return this.esFarmaciaProduct;
    }
  },
  stock: {
    type: Number,
    min: 0,
    default: 0,
    required: function() {
      return this.esFarmaciaProduct;
    }
  },
  stockMinimo: {
    type: Number,
    default: 5,
    min: 0
  },
  precioOferta: {
    type: Number,
    min: 0
  },
  lote: String,
  fechaVencimiento: Date,
  disponible: {
    type: Boolean,
    default: true
  },
  esFarmaciaProduct: {
    type: Boolean,
    default: true // Por defecto los productos son creados por farmacias
  },
  
  // Reservas temporales para cotizaciones
  reservas: [{
    cotizacionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cotizacion',
      required: true
    },
    cantidad: {
      type: Number,
      required: true,
      min: 1
    },
    fechaCreacion: {
      type: Date,
      required: true,
      default: Date.now
    },
    fechaExpiracion: {
      type: Date,
      required: true
    },
    
  }],


  
  // Información para inventarios múltiples (para productos del sistema)
  inventarios: [{
    farmacia: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Farmacia'
    },
    cantidad: {
      type: Number,
      required: true,
      min: 0
    },
    precio: {
      type: Number,
      required: true,
      min: 0
    },
    precioOferta: {
      type: Number,
      min: 0
    },
    stockMinimo: {
      type: Number,
    },
    lote: String,
    fechaVencimiento: Date,
    disponible: {
      type: Boolean,
      default: true
    },
    ultimaActualizacion: {
      type: Date,
      default: null
    }
  }]
}, {
  timestamps: true
});

// Índices para optimizar búsquedas
productSchema.index({ nombre: "text", principioActivo: "text", laboratorio: "text" });
productSchema.index({ categoria: 1 });
productSchema.index({ estado: 1 });
productSchema.index({ requiereReceta: 1 });
productSchema.index({ farmacia: 1 });
productSchema.index({ "inventarios.farmacia": 1 });
productSchema.index({ codigoBarras: 1 });
productSchema.index({ esFarmaciaProduct: 1 });

// Método para obtener inventario por farmacia (para productos del sistema)
productSchema.methods.getInventarioPorFarmacia = function(farmaciaId) {
  return this.inventarios.find(inv => inv.farmacia.toString() === farmaciaId.toString());
};

// Método para verificar disponibilidad
productSchema.methods.estaDisponibleEn = function(farmaciaId) {
  if (this.esFarmaciaProduct) {
    // Para productos de farmacia, verificar que la farmacia sea la propietaria
    return this.farmacia.toString() === farmaciaId.toString() && 
           this.disponible && 
           this.stock > 0;
  } else {
    // Para productos del sistema, verificar inventario
    const inventario = this.getInventarioPorFarmacia(farmaciaId);
    return inventario && inventario.disponible && inventario.cantidad > 0;
  }
};

// Método para obtener precio por farmacia
productSchema.methods.getPrecioPorFarmacia = function(farmaciaId) {
  if (this.esFarmaciaProduct) {
    if (this.farmacia.toString() === farmaciaId.toString()) {
      return this.precioOferta || this.precio;
    }
    return null;
  } else {
    const inventario = this.getInventarioPorFarmacia(farmaciaId);
    return inventario ? (inventario.precioOferta || inventario.precio) : null;
  }
};

// Middleware para validar que solo se use un tipo de inventario
productSchema.pre('save', function(next) {
  if (this.esFarmaciaProduct) {
    // Si es producto de farmacia, limpiar inventarios
    this.inventarios = [];
  } else {
    // Si es producto del sistema, limpiar campos de farmacia individual
    this.farmacia = undefined;
    this.precio = undefined;
    this.stock = undefined;
    // No limpiar stockMinimo ya que también se usa en inventarios
    this.precioOferta = undefined;
    this.lote = undefined;
    this.fechaVencimiento = undefined;
    this.disponible = undefined;
  }
  next();
});

module.exports = mongoose.model('Producto', productSchema);
