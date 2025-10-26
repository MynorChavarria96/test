const PDFDocument = require('pdfkit-table');

async function generarPDFCotizacion(cotizacion) {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: 'LETTER',
                margin: 50,
                bufferPages: true
            });

            let buffers = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => {
                const pdfData = Buffer.concat(buffers);
                resolve(pdfData);
            });

            // Encabezado
            doc.fontSize(20).text('Cotización', { align: 'center' });
            doc.fontSize(16).font('Helvetica-Bold').text(`No. ${cotizacion.numeroIdentificador}`, { align: 'center' });
            doc.moveDown();

            // Información de la farmacia
            doc.fontSize(12).font('Helvetica-Bold').text('Farmacia:');
            doc.fontSize(10).font('Helvetica')
                .text(`${cotizacion.farmacia.nombre}`)
                .text(`${cotizacion.farmacia.direccion.texto}`)
                .text(`Tel: ${cotizacion.farmacia.telefono}`)
                .text(`Email: ${cotizacion.farmacia.email}`);
            doc.moveDown();

            // Información del cliente
            doc.fontSize(12).font('Helvetica-Bold').text('Cliente:');
            doc.fontSize(10).font('Helvetica')
                .text(`${cotizacion.cliente.nombre}`)
                .text(`Tel: ${cotizacion.cliente.telefono}`)
                .text(`Email: ${cotizacion.cliente.email}`);
            doc.moveDown();

            // Información de la cotización
            doc.fontSize(12).font('Helvetica-Bold').text('Detalles de la Cotización:');
            doc.fontSize(10).font('Helvetica')
                .text(`Fecha: ${new Date(cotizacion.createdAt).toLocaleDateString()}`)
                .text(`Estado: ${cotizacion.estado.toUpperCase()}`)
                .text(`Método de entrega: ${cotizacion.metodoEntrega === 'recoger_farmacia' ? 'Recoger en farmacia' : 'Entrega a domicilio'}`);
            
            if (cotizacion.metodoEntrega === 'entrega_domicilio' && cotizacion.direccionEntrega) {
                doc.text(`Dirección de entrega: ${cotizacion.direccionEntrega.texto || 'No especificada'}`);
            }
            doc.moveDown();
            console.log('Procesando productos para PDF:', cotizacion.productos);
            
            // Tabla de productos - versión simplificada
            const headers = ['Producto', 'Presentación', 'Cantidad', 'Precio Unit.', 'Subtotal'];
            const rows = cotizacion.productos.map(item => [
                item.producto.nombre,
                item.producto.presentacion,
                item.cantidad.toString(),
                `Q ${item.precioUnitario.toFixed(2)}`,
                `Q ${item.subtotal.toFixed(2)}`
            ]);

            console.log('Filas generadas:', rows); // Debug

            // Crear la tabla
            doc.table({
                title: "Productos Solicitados",
                subtitle: "Detalle de medicamentos y productos",
                headers: headers,
                rows: rows
            }, {
                columnSpacing: 10,
                padding: 5,
                prepareHeader: () => doc.font('Helvetica-Bold').fontSize(10),
                prepareRow: (row, indexColumn, indexRow) => {
                    doc.font('Helvetica').fontSize(9);
                }
            });

            doc.moveDown();

            // Totales
            const totalesStartX = 350;
            const totalesWidth = 180;
            const lineHeight = 25;
            const padding = 8;
            
            // Calcular altura total del recuadro
            let totalHeight = lineHeight * (cotizacion.descuentoTotal > 0 ? 4 : 3) + padding * 2;
            
            // Dibujar el recuadro con línea más sutil
            doc.lineWidth(0.5)
               .strokeColor('#666666')
               .rect(totalesStartX, doc.y, totalesWidth, totalHeight)
               .stroke();
            
            // Posición inicial Y
            let currentY = doc.y + padding;
            
            // Función helper para escribir línea de total
            const writeTotalLine = (label, value, isBold = false, isTotal = false) => {
                if (isBold) doc.font('Helvetica-Bold');
                else doc.font('Helvetica');
                
                // Ajustar el tamaño de fuente según si es total o no
                const fontSize = isTotal ? 11 : 10;
                
                doc.fontSize(fontSize)
                   .fillColor('#000000')
                   .text(label, 
                         totalesStartX + 15, 
                         currentY, 
                         { width: 80, align: 'left' })
                   .text(`Q ${value.toFixed(2)}`,
                         totalesStartX + 95,
                         currentY,
                         { width: 70, align: 'right' });
                
                currentY += lineHeight;
            };
            
            // Escribir líneas de totales
            writeTotalLine('Subtotal:', cotizacion.subtotal);
            writeTotalLine('IVA (12%):', cotizacion.impuestos);
            
            if (cotizacion.descuentoTotal > 0) {
                writeTotalLine('Descuento:', cotizacion.descuentoTotal);
            }
            
            // Línea separadora antes del total más sutil
            doc.lineWidth(0.5)
               .strokeColor('#666666')
               .moveTo(totalesStartX + 10, currentY - lineHeight/2)
               .lineTo(totalesStartX + totalesWidth - 10, currentY - lineHeight/2)
               .stroke();
            
            // Total final en negrita
            writeTotalLine('TOTAL:', cotizacion.total, true, true);

            // Notas
            if (cotizacion.notas) {
                doc.moveDown()
                    .font('Helvetica-Bold').text('Notas:')
                    .font('Helvetica').text(cotizacion.notas);
            }

            // Información adicional
            doc.moveDown()
                .moveDown()
                .moveDown()
                .moveDown()
                .fontSize(8)
                .font('Helvetica')
                .text(`Esta cotización es válida hasta: ${new Date(cotizacion.fechaExpiracion || new Date()).toLocaleDateString('es-GT', { 
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                })}`, {
                    align: 'right'
                });

            // Finalizar el documento
            doc.end();

        } catch (error) {
            reject(error);
        }
    });
}

module.exports = { generarPDFCotizacion };