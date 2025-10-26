const mongoose = require('mongoose');

const quotationSchema = new mongoose.Schema({
  numeroIdentificador: {
    type: String,
    required: true,
    unique: true,
    default: function() {
      // Generar un número identificador único basado en la fecha y un número aleatorio
      const fecha = new Date();
      const random = Math.floor(Math.random() * 10000);
      return `COT-${fecha.getFullYear()}${(fecha.getMonth() + 1).toString().padStart(2, '0')}${fecha.getDate().toString().padStart(2, '0')}-${random.toString().padStart(4, '0')}`;
    }
  },
  cliente: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Usuario',
    required: true
  },
  farmacia: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Farmacia',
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
      max: 100 // porcentaje
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  subtotal: {
    type: Number,
    required: true,
    min: 0,
    default: 0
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
    min: 0,
    default: 0
  },
  estado: {
    type: String,
    enum: ['pendiente', 'confirmada', 'parcialmente_vendida', 'vendida', 'cancelada', 'expirada'],
    default: 'pendiente'
  },
  fechaExpiracion: {
    type: Date,
    required: true,
    default: function () {
      // Obtener la fecha actual en Guatemala
      const now = new Date();
      const GToffset = -6 * 60; // UTC-6
      const nowGT = new Date(now.getTime() + GToffset * 60 * 1000);
      
      // Añadir 7 días y establecer la hora a 23:59:59
      const expDate = new Date(nowGT.getTime() + 7 * 24 * 60 * 60 * 1000);
      expDate.setHours(23, 59, 59, 999);
      
      return expDate;
    }
  },
  notas: String,
  metodoEntrega: {
    type: String,
    enum: ['recoger_farmacia', 'entrega_domicilio'],
    default: 'recoger_farmacia'
  },
  direccionEntrega: {
    calle: String,
    ciudad: String,
    departamento: String,
    codigoPostal: String,
    referencias: String,
    coordenadas: {
      lat: Number,
      lng: Number
    }
  },
  ventaAsociada: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Venta'
  }
}, {
  timestamps: true
});

// Middleware para validación pre-save
quotationSchema.pre('save', function(next) {
  // Validar que haya al menos un producto
  if (!this.productos || this.productos.length === 0) {
    return next(new Error('La cotización debe tener al menos un producto'));
  }

  // Calcular y validar totales
  const subtotalCalculado = Math.round(this.productos.reduce((sum, item) => sum + item.subtotal, 0) * 100) / 100;
  const descuentoTotal = Math.round((this.descuentoTotal || 0) * 100) / 100;
  const totalCalculado = Math.round((subtotalCalculado - descuentoTotal) * 100) / 100;

  // Actualizar los valores
  this.subtotal = subtotalCalculado;
  this.descuentoTotal = descuentoTotal;
  this.total = totalCalculado;

  // Calcular impuesto informativo (12% del subtotal)
  this.impuestos = Math.round((this.subtotal * 0.12) * 100) / 100;

  // Validar fecha de expiración usando zona horaria de Guatemala
  const now = new Date();
  const expDate = new Date(this.fechaExpiracion);
  
  // Ajustar a la zona horaria de Guatemala (UTC-6)
  const GToffset = -6 * 60;
  const nowGT = new Date(now.getTime() + GToffset * 60 * 1000);
  const expDateGT = new Date(expDate.getTime() + GToffset * 60 * 1000);
  
  // Comparar solo las fechas sin la hora
  const nowDate = new Date(nowGT.getFullYear(), nowGT.getMonth(), nowGT.getDate());
  const expDateTime = new Date(expDateGT.getFullYear(), expDateGT.getMonth(), expDateGT.getDate());
  
  console.log('Validación de fecha - Actual (GT):', nowDate);
  console.log('Validación de fecha - Expiración (GT):', expDateTime);
  
  if (!this.fechaExpiracion || expDateTime < nowDate) {
    return next(new Error('La fecha de expiración debe ser futura'));
  }

  next();
});

// Middleware para generar número identificador único
quotationSchema.pre('save', async function (next) {
  if (this.isNew) {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const timestamp = `${year}${month}${day}`;
    // Generar número aleatorio más grande y usar milisegundos para mayor unicidad
    const milliseconds = String(date.getMilliseconds()).padStart(3, '0');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    
    let intentos = 0;
    const maxIntentos = 10;
    
    while (intentos < maxIntentos) {
      const numeroIdentificador = `COT-${timestamp}-${random}${milliseconds}`;
      
      // Verificar si ya existe una cotización con este número
      const existente = await mongoose.model('Cotizacion').findOne({ numeroIdentificador });
      
      if (!existente) {
        this.numeroIdentificador = numeroIdentificador;
        break;
      }
      
      // Si existe, generar un nuevo número aleatorio
      const nuevoRandom = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
      random = nuevoRandom;
      intentos++;
    }
    
    // Si después de varios intentos no se pudo generar un número único, lanzar error
    if (intentos === maxIntentos) {
      throw new Error('No se pudo generar un número de cotización único después de varios intentos');
    }
  }
  next();
});

// Índices
quotationSchema.index({ numeroIdentificador: 1 });
quotationSchema.index({ cliente: 1 });
quotationSchema.index({ farmacia: 1 });
quotationSchema.index({ estado: 1 });
quotationSchema.index({ fechaExpiracion: 1 });
quotationSchema.index({ createdAt: -1 });

// Método para verificar si está expirada
quotationSchema.methods.estaExpirada = function () {
  // Convertir las fechas a la zona horaria de Guatemala (UTC-6)
  const now = new Date();
  const expDate = new Date(this.fechaExpiracion);
  
  // Ajustar a la zona horaria de Guatemala (UTC-6 = -6 * 60 minutos)
  const GToffset = -6 * 60;
  const nowGT = new Date(now.getTime() + GToffset * 60 * 1000);
  const expDateGT = new Date(expDate.getTime() + GToffset * 60 * 1000);
  
  console.log('Fecha actual (GT):', nowGT.toISOString());
  console.log('Fecha de expiración (GT):', expDateGT.toISOString());
  
  // Comparar solo la fecha (sin la hora)
  const nowDate = new Date(nowGT.getFullYear(), nowGT.getMonth(), nowGT.getDate());
  const expDateTime = new Date(expDateGT.getFullYear(), expDateGT.getMonth(), expDateGT.getDate());
  
  return nowDate > expDateTime;
};

// Método para calcular totales
quotationSchema.methods.calcularTotales = function () {
  // Calcular el subtotal (suma de los subtotales de los productos)
  this.subtotal = this.productos.reduce((sum, item) => sum + item.subtotal, 0);

  // Calcular el impuesto (12% del subtotal) - Solo informativo
  this.impuestos = Math.round((this.subtotal / 1.12) * 0.12 * 100) / 100;

  // Calcular el total (subtotal - descuentos)
  this.total = this.subtotal - (this.descuentoTotal || 0);

  // Redondear valores a 2 decimales
  this.subtotal = Math.round(this.subtotal * 100) / 100;
  this.total = Math.round(this.total * 100) / 100;

  return this;
};

module.exports = mongoose.model('Cotizacion', quotationSchema);
