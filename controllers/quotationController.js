const Cotizacion = require('../models/Cotizacion');
const Producto = require('../models/Producto');
const Farmacia = require('../models/Farmacia');

const QuotationController = {
    validateAndCalculateProducts: async function(productos, cotizacion = null) {
        if (!productos || !Array.isArray(productos) || productos.length === 0) {
            throw new Error('Debe incluir al menos un producto en la cotización');
        }

        const productosDetalle = [];

        for (const item of productos) {
            if (!item.productoId || !item.cantidad) {
                throw new Error('Cada producto debe incluir productoId y cantidad');
            }

            if (typeof item.cantidad !== 'number' || item.cantidad <= 0) {
                throw new Error('La cantidad debe ser un número mayor a 0');
            }

            const producto = await Producto.findById(item.productoId);
            if (!producto) {
                throw new Error(`El producto con ID ${item.productoId} no existe`);
            }

            // Calcular reservas activas
            const now = new Date();
            const reservasActivas = producto.reservas?.filter(r => new Date(r.fechaExpiracion) > now) || [];
            
            console.log(`Validando stock para ${producto.nombre}:`);
            console.log('Stock total:', producto.stock);
            console.log('Reservas activas:', reservasActivas);

            const stockReservado = reservasActivas.reduce((total, reserva) => total + reserva.cantidad, 0);
            const stockDisponible = producto.stock - stockReservado;

            console.log('Stock reservado:', stockReservado);
            console.log('Stock disponible:', stockDisponible);

            if (stockDisponible < item.cantidad) {
                throw new Error(
                    `Stock insuficiente para ${producto.nombre}.\n` +
                    `Solicitado: ${item.cantidad}, Disponible: ${stockDisponible}.\n` +
                    `Es posible que la existencia mostrada se encuentre en reserva.`
                );
            }

            if (cotizacion) {
                const fechaExpiracion = new Date();
                fechaExpiracion.setDate(fechaExpiracion.getDate() + 7);

                const nuevaReserva = {
                    cotizacionId: cotizacion._id, // ID de la cotización
                    cantidad: item.cantidad,
                    fechaCreacion: new Date(),
                    fechaExpiracion,
                    detallesCotizacion: {
                        producto: producto._id,
                        precioUnitario: producto.precio,
                        nombreProducto: producto.nombre,
                        presentacion: producto.presentacion,
                        subtotal: producto.precio * item.cantidad,
                        numeroIdentificador: cotizacion.numeroIdentificador // Número identificador de la cotización
                    }
                };

                console.log('Creando reserva para cotización:', cotizacion._id);
                await Producto.findByIdAndUpdate(producto._id, {
                    $push: { reservas: nuevaReserva }
                });

                console.log('Reserva creada:', nuevaReserva);
            }

            const precioUnitario = producto.precio;
            const subtotal = precioUnitario * item.cantidad;

            productosDetalle.push({
                producto: producto._id,
                cantidad: item.cantidad,
                precioUnitario,
                subtotal,
                descuento: 0
            });
        }

        return { productosDetalle };
    },

    createQuotation: async function(quotationData, userId) {
        if (!userId || !quotationData || !quotationData.productos || quotationData.productos.length === 0) {
            throw new Error('Se requieren los datos de la cotización, el ID del usuario y al menos un producto');
        }

        const { farmaciaId, productos, metodoEntrega, direccionEntrega, notas } = quotationData;

        if (!farmaciaId) {
            throw new Error('Se requiere especificar una farmacia');
        }

        // Validar farmacia
        const farmacia = await Farmacia.findById(farmaciaId);
        if (!farmacia || farmacia.estado !== 'activa' || !farmacia.verificada) {
            throw new Error('La farmacia no está disponible');
        }

        try {
            // Primero validar y calcular los productos
            const { productosDetalle } = await this.validateAndCalculateProducts(productos);
            
            // Crear la cotización con los productos ya validados
            const cotizacion = new Cotizacion({
                cliente: userId,
                farmacia: farmaciaId,
                productos: productosDetalle, // Agregamos los productos desde el inicio
                metodoEntrega: metodoEntrega || 'recoger_farmacia',
                direccionEntrega: metodoEntrega === 'entrega_domicilio' ? direccionEntrega : undefined,
                notas,
                estado: 'pendiente'
            });

            try {
                // Primero guardamos la cotización
                cotizacion.calcularTotales();
                await cotizacion.save();
                console.log('Cotización guardada con ID:', cotizacion._id);

                // Ahora validamos los productos y creamos las reservas
                await this.validateAndCalculateProducts(productos, cotizacion);

                console.log('Reservas creadas exitosamente para la cotización:', cotizacion.numeroIdentificador);

                console.log('Cotización creada exitosamente:', cotizacion._id);
                return await this.populateCotizacion(cotizacion);

            } catch (error) {
                // Si algo falla, eliminar la cotización
                await Cotizacion.findByIdAndDelete(cotizacion._id);
                throw error;
            }
        } catch (error) {
            console.error('Error al crear la cotización:', error);
            throw error;
        }
    },

    cleanExpiredReservations: async function() {
        const now = new Date();
        const productos = await Producto.find({
            'reservas.fechaExpiracion': { $lt: now }
        });

        for (const producto of productos) {
            const reservasActivas = producto.reservas.filter(r => new Date(r.fechaExpiracion) > now);
            const stockReservado = reservasActivas.reduce((total, r) => total + r.cantidad, 0);
            const stockDisponible = producto.stock - stockReservado;
            
            await Producto.findByIdAndUpdate(producto._id, {
                reservas: reservasActivas,
                stockDisponible
            });
        }
    },

    populateCotizacion: async function(cotizacion) {
        return await cotizacion.populate([
            {
                path: 'farmacia',
                select: 'nombre direccion telefono email'
            },
            {
                path: 'cliente',
                select: 'nombre email telefono'
            },
            {
                path: 'productos.producto',
                select: 'nombre precio presentacion'
            }
        ]);
    },

    getCotizacion: async function(id, userId, role) {
        const cotizacion = await Cotizacion.findById(id);
        if (!cotizacion) {
            throw new Error('Cotización no encontrada');
        }

        if (role !== 'admin' &&
            cotizacion.cliente.toString() !== userId &&
            cotizacion.farmacia.toString() !== userId) {
            throw new Error('No autorizado para ver esta cotización');
        }

        return await this.populateCotizacion(cotizacion);
    },

    updateQuotationStatus: async function(id, estado, userId, role) {
        const cotizacion = await Cotizacion.findById(id);
        if (!cotizacion) {
            throw new Error('Cotización no encontrada');
        }

        if (role !== 'admin' && cotizacion.farmacia.toString() !== userId) {
            throw new Error('No autorizado para actualizar esta cotización');
        }

        cotizacion.estado = estado;
        await cotizacion.save();

        return await this.populateCotizacion(cotizacion);
    }
};

module.exports = QuotationController;