const Producto = require('../models/Producto');
const VentaNueva = require('../models/VentaNueva');
const Cotizacion = require('../models/Cotizacion');

// Obtener estadísticas de la farmacia
const obtenerEstadisticasFarmacia = async (req, res) => {
    try {
        // Verificar que el usuario sea una farmacia y tenga farmaciaId
        if (req.user.tipoUsuario !== 'farmacia' || !req.user.farmaciaId) {
            return res.status(403).json({
                success: false,
                message: 'Acceso denegado. Se requiere ser una farmacia.'
            });
        }

        const farmaciaId = req.user.farmaciaId;
        const now = new Date();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        console.log('Calculando estadísticas para farmaciaId:', farmaciaId);

        // Productos activos
        const productosActivos = await Producto.countDocuments({
            farmacia: farmaciaId,
            estado: { $ne: 'inactivo' } // consideramos activos todos los que no estén explícitamente inactivos
        });

        // Ventas del mes actual
        const ventasDelMes = await VentaNueva.countDocuments({
            farmacia: farmaciaId,
            createdAt: { $gte: firstDayOfMonth }
        });

        // Ventas por tipo de pago del mes actual
        const ventasPorTipoPago = await VentaNueva.aggregate([
            {
                $match: {
                    farmacia: farmaciaId,
                    createdAt: { $gte: firstDayOfMonth }
                }
            },
            {
                $group: {
                    _id: '$metodoPago.tipo',
                    count: { $sum: 1 },
                    total: { $sum: '$total' }
                }
            }
        ]);

        // Formatear las ventas por tipo de pago
        const ventasPorMetodo = {
            efectivo: { cantidad: 0, total: 0 },
            tarjeta_credito: { cantidad: 0, total: 0 },
            tarjeta_debito: { cantidad: 0, total: 0 }
        };

        ventasPorTipoPago.forEach(venta => {
            if (ventasPorMetodo[venta._id]) {
                ventasPorMetodo[venta._id] = {
                    cantidad: venta.count,
                    total: venta.total
                };
            }
        });

        // Cotizaciones pendientes
        const cotizacionesPendientes = await Cotizacion.countDocuments({
            farmacia: farmaciaId,
            estado: 'pendiente'
        });

        // Productos con stock bajo (menos de 10 unidades)
        const stockBajo = await Producto.countDocuments({
            farmacia: farmaciaId,
            stock: { $lt: 10, $gt: 0 }
        });

        res.json({
            success: true,
            data: {
                productosActivos,
                ventasDelMes,
                //ventasPorMetodo,
                cotizacionesPendientes,
                stockBajo
            }
        });

    } catch (error) {
        console.error('Error al obtener estadísticas:', error);
        res.status(500).json({
            success: false,
            message: 'Error al obtener estadísticas',
            error: error.message,
            farmaciaId: req.user.farmaciaId,
            tipoUsuario: req.user.tipoUsuario
        });
    }
};

module.exports = {
    obtenerEstadisticasFarmacia
};