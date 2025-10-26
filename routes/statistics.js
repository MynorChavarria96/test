const express = require('express');
const router = express.Router();
const { auth: authMiddleware } = require('../middleware/auth');
const {
    obtenerEstadisticasFarmacia
} = require('../controllers/statisticsController');

// Obtener estadísticas de la farmacia
router.get('/pharmacy', authMiddleware, obtenerEstadisticasFarmacia);

module.exports = router;