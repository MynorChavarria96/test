const mongoose = require('mongoose');

const compraSchema = new mongoose.Schema({
  numeroFactura: {
    type: String,
    required: true,
    unique: true
  },
  proveedor: {
    nombre: {
      type: String,
      required: true
    },
    nit: {
      type: String,
      required: true
    },
    direccion: String,
    telefono: String,
    email: String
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
    subtotal: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  subtotal: {
    type: Number,
    required: true,
    min: 0
  },
  impuestos: {
    type: Number,
    required: true,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  },
  fechaCompra: {
    type: Date,
    required: true,
    default: Date.now
  },
  notas: String
}, {
  timestamps: true
});

// Middleware para calcular totales antes de guardar
compraSchema.pre('save', function(next) {
  // Calcular subtotal
  this.subtotal = this.productos.reduce((sum, item) => sum + item.subtotal, 0);
  
  // Calcular IVA (12%)
  this.impuestos = Math.round((this.subtotal * 0.12) * 100) / 100;
  
  // Calcular total
  this.total = Math.round((this.subtotal + this.impuestos) * 100) / 100;
  
  next();
});

// Middleware para actualizar el stock de productos
compraSchema.pre('save', async function(next) {
  if (this.isNew || this.isModified('productos')) {
    try {
      const Producto = mongoose.model('Producto');
      
      // Actualizar stock de cada producto
      for (const item of this.productos) {
        await Producto.findByIdAndUpdate(
          item.producto,
          { $inc: { stock: item.cantidad } },
          { new: true }
        );
      }
      
      next();
    } catch (error) {
      next(error);
    }
  } else {
    next();
  }
});

module.exports = mongoose.model('Compra', compraSchema);