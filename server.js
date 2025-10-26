const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Importar rutas - actualizado geolocalización
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const pharmacyRoutes = require('./routes/pharmacies');
const productRoutes = require('./routes/products');
const quotationRoutes = require('./routes/quotations');
const saleRoutes = require('./routes/sales');
const statisticsRoutes = require('./routes/statistics');
const reportRoutes = require('./routes/reports');
const comprasRoutes = require('./routes/compras');

const app = express();

// Configuración de seguridad
app.use(helmet());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 100 // máximo 100 requests por IP cada 15 minutos
});
app.use('/api/', limiter);

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000' || 'https://lmq0w7vc-5000.use2.devtunnels.ms',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Conexión a MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/farmacia', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ Conectado a MongoDB'))
.catch(err => console.error('❌ Error conectando a MongoDB:', err));

// Rutas
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/pharmacies', pharmacyRoutes);
app.use('/api/products', productRoutes);
app.use('/api/compras', comprasRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/quotes', quotationRoutes); // Mantener temporalmente para compatibilidad
app.use('/api/sales', saleRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/reports', reportRoutes);


// Manejo de errores global
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    message: 'Error interno del servidor',
    error: process.env.NODE_ENV === 'development' ? err.message : 'Algo salió mal'
  });
});

// Manejo de rutas no encontradas
app.use('*', (req, res) => {
  res.status(404).json({ message: 'Ruta no encontrada' });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await new Promise((resolve, reject) => {
      const server = app.listen(PORT)
        .once('error', (err) => {
          if (err.code === 'EADDRINUSE') {
            console.log(`⚠️ Puerto ${PORT} está en uso, intentando con el puerto ${PORT + 1}`);
            server.close();
            app.listen(PORT + 1)
              .once('listening', () => {
                console.log(`🚀 Servidor ejecutándose en puerto ${PORT + 1}`);
                resolve();
              })
              .once('error', reject);
          } else {
            reject(err);
          }
        })
        .once('listening', () => {
          console.log(`🚀 Servidor ejecutándose en puerto ${PORT}`);
          resolve();
        });
    });
    
    console.log(`📊 Entorno: ${process.env.NODE_ENV || 'development'}`);
  } catch (error) {
    console.error('Error al iniciar el servidor:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;
