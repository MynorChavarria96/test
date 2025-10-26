const mongoose = require('mongoose');

const saleSchema = new mongoose.Schema({
  numeroVenta: {
    type: String,
    required: true,
    unique: true
  },
  cotizacion: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cotizacion'
  },
  cliente: {
    tipo: {
      type: String,
      required: true,
      enum: ['Usuario', 'cliente']
    },
    ref: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Usuario',
      required: function() {
        return this.cliente.tipo === 'Usuario';
      }
    },
    datos: {
      nit: {
        type: String,
        required: true,
        default: 'CF'
      },
      nombre: {
        type: String,
        required: true,
        default: 'Consumidor Final'
      },
      direccion: String,
      telefono: String,
      email: String
    }
  },
  farmacia: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Farmacia',
    required: true
  },
  empleadoVendedor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  productos: [{
    producto: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Producto',
      required: true
    },
    cantidad: {
      type: Number,
      required: true,
      min: 1
    },
    precioUnitario: {
      type: Number,
      required: true,
      min: 0
    },
    descuento: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0
    },
    lote: String,
    fechaVencimiento: Date
  }],
  subtotal: {
    type: Number,
    required: true,
    min: 0
  },
  impuestos: {
    type: Number,
    default: 0,
    min: 0
  },
  descuentoTotal: {
    type: Number,
    default: 0,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  },
  metodoPago: {
    tipo: {
      type: String,
      enum: ['efectivo', 'tarjeta_credito', 'tarjeta_debito'],
      required: true
    },
    detalles: {
      // Para efectivo
      montoRecibido: Number,
      cambio: Number,
      // Para tarjetas
      numeroAutorizacion: String,
      ultimosCuatroDigitos: String,
      tipoTarjeta: String,
      // Para transferencia
      numeroReferencia: String,
      banco: String,
      // Para mixto
      pagos: [{
        metodo: String,
        monto: Number,
        detalles: mongoose.Schema.Types.Mixed
      }]
    }
  },
  estado: {
    type: String,
    enum: ['completada', 'cancelada', 'devuelta', 'parcialmente_devuelta'],
    default: 'completada'
  },
  tipoVenta: {
    type: String,
    enum: ['mostrador', 'cotizacion', 'entrega_domicilio'],
    default: 'mostrador'
  },
  facturacion: {
    tipoDocumento: {
      type: String,
      enum: ['boleta', 'factura'],
      default: 'boleta'
    },
    serie: String,
    numeroDocumento: String,
    nitCliente: String,
    nombreFacturacion: String,
    direccionFacturacion: String
  },
  notas: String,
  fechaVenta: {
    type: Date,
    default: Date.now
  },
  // Para devoluciones
  devolucion: {
    fecha: Date,
    motivo: String,
    productos: [{
      producto: mongoose.Schema.Types.ObjectId,
      cantidad: Number,
      monto: Number
    }],
    montoTotal: Number,
    autorizado: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Usuario'
    }
  }
}, {
  timestamps: true
});

// Middleware para generar número de venta
saleSchema.pre('save', async function(next) {
  if (this.isNew) {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.numeroVenta = `VTA-${timestamp.slice(-8)}-${random}`;
  }
  next();
});

// Índices
saleSchema.index({ numeroVenta: 1 });
saleSchema.index({ cliente: 1 });
saleSchema.index({ farmacia: 1 });
saleSchema.index({ empleadoVendedor: 1 });
saleSchema.index({ estado: 1 });
saleSchema.index({ fechaVenta: -1 });
saleSchema.index({ cotizacion: 1 });

// Método para calcular totales
saleSchema.methods.calcularTotales = function() {
  this.subtotal = this.productos.reduce((sum, item) => sum + item.subtotal, 0);
  this.total = this.subtotal + this.impuestos - this.descuentoTotal;
  return this;
};

// Método para verificar si puede ser devuelta
saleSchema.methods.puedeSerDevuelta = function() {
  const ahora = new Date();
  const fechaLimite = new Date(this.fechaVenta);
  fechaLimite.setDate(fechaLimite.getDate() + 30); // 30 días para devolución
  return ahora <= fechaLimite && this.estado === 'completada';
};

module.exports = mongoose.model('VentaNueva', saleSchema);
