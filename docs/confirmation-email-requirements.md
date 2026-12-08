# Confirmación por correo — requisito pendiente de integración

El correo transaccional se enviará únicamente después de verificar la aprobación real del pago y confirmar la reserva. Todavía no se envía correo en Preview.

Datos obligatorios desde la reserva y los movimientos financieros verificados: código y referencia, alojamiento, llegada, salida, huéspedes, total, importe abonado neto y saldo pendiente.

Texto condicional si el saldo pendiente es mayor que cero: "El saldo restante de {{saldo_formateado}} se paga durante el check-in." Si el saldo es cero: "Tu reserva está completamente pagada." Calcular el saldo con el registro financiero vigente, no con la selección del formulario. No duplicar pagos en el correo por reintentos. Mantener el recordatorio en el comprobante y en la confirmación visual.

Resumen de condiciones previstas: cambios sujetos a disponibilidad sin penalidad con al menos 24 horas antes de la entrada; cancelación con ese plazo devuelve lo abonado; fuera del plazo no se permite reagendar y se aplica penalidad del 50 % del total hasta lo abonado. Reembolso por excedente en cambios de tarifa; plazo máximo de 10 días calendario desde la solicitud de devolución, respetando derechos y plazos legales más favorables. Enlazar políticas vigentes y respetar la versión aceptada por cada reserva. Hora de entrada 15:00 Colombia provisional hasta confirmación comercial. No enviar notificaciones reales desde pruebas.