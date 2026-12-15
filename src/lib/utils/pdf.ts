import { jsPDF } from 'jspdf';
import type { ConsolidatedBill, Order, Restaurant } from '@/src/types';
import { formatCurrency } from './currency';
import { formatTimestamp } from './timezone';

export function downloadOrderInvoicePdf(order: Order, restaurant: Restaurant): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(restaurant.name, 44, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (restaurant.address) {
    doc.text(restaurant.address, 44, y);
    y += 14;
  }
  if (restaurant.phone || restaurant.email) {
    doc.text([restaurant.phone, restaurant.email].filter(Boolean).join('  |  '), 44, y);
    y += 18;
  }

  doc.setDrawColor(210);
  doc.line(44, y, pageWidth - 44, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Order Summary #${order.orderNumber}`, 44, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Table: ${order.tableNumber}`, pageWidth - 44, y, { align: 'right' });
  y += 16;
  doc.text(`Date: ${formatTimestamp(order.createdAt, restaurant.timezone)}`, 44, y);
  if (order.sessionCode) {
    doc.text(`Session: ${order.sessionCode}`, pageWidth - 44, y, { align: 'right' });
    y += 14;
  }
  doc.text(`Payment: ${order.paymentStatus.toUpperCase()}`, pageWidth - 44, y, { align: 'right' });
  y += 24;

  doc.setFillColor(245, 243, 238);
  doc.rect(44, y - 12, pageWidth - 88, 22, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Item', 52, y + 3);
  doc.text('Qty', pageWidth - 190, y + 3, { align: 'right' });
  doc.text('Unit', pageWidth - 120, y + 3, { align: 'right' });
  doc.text('Amount', pageWidth - 52, y + 3, { align: 'right' });
  y += 22;

  doc.setFont('helvetica', 'normal');
  for (const item of order.items) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    const foodTag =
      item.foodType === 'veg'
        ? '[Veg]'
        : item.foodType === 'nonVeg'
          ? '[Non-Veg]'
          : '[Unclassified]';
    const label = [
      foodTag,
      item.name,
      item.selectedVariant ? `(${item.selectedVariant.name})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    doc.text(label.slice(0, 52), 52, y);
    doc.text(String(item.quantity), pageWidth - 190, y, { align: 'right' });
    doc.text(formatCurrency(item.unitPrice, restaurant.currency), pageWidth - 120, y, { align: 'right' });
    doc.text(formatCurrency(item.lineTotal, restaurant.currency), pageWidth - 52, y, { align: 'right' });
    y += 16;

    if (item.selectedAddons.length > 0) {
      doc.setFontSize(8.5);
      doc.setTextColor(100);
      doc.text(`+ ${item.selectedAddons.map((a) => a.name).join(', ')}`, 60, y);
      doc.setFontSize(10);
      doc.setTextColor(0);
      y += 14;
    }
  }

  y += 8;
  doc.line(44, y, pageWidth - 44, y);
  y += 20;

  const rightLabelX = pageWidth - 180;
  const rightValueX = pageWidth - 52;

  doc.text('Subtotal', rightLabelX, y);
  doc.text(formatCurrency(order.subtotal, restaurant.currency), rightValueX, y, { align: 'right' });
  y += 16;

  if (order.discountAmount > 0) {
    doc.text('Discount', rightLabelX, y);
    doc.text(`-${formatCurrency(order.discountAmount, restaurant.currency)}`, rightValueX, y, { align: 'right' });
    y += 16;
  }

  if (order.gstAmount > 0) {
    doc.text(`GST (${order.gstRateSnapshot}%)`, rightLabelX, y);
    doc.text(formatCurrency(order.gstAmount, restaurant.currency), rightValueX, y, { align: 'right' });
    y += 16;
  }

  if (order.serviceChargeAmount > 0) {
    doc.text(`Service Charge (${order.serviceChargeRateSnapshot}%)`, rightLabelX, y);
    doc.text(formatCurrency(order.serviceChargeAmount, restaurant.currency), rightValueX, y, { align: 'right' });
    y += 16;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Grand Total', rightLabelX, y);
  doc.text(formatCurrency(order.totalAmount, restaurant.currency), rightValueX, y, { align: 'right' });
  y += 34;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text('Thank you for dining with us.', pageWidth / 2, y, { align: 'center' });

  doc.save(`order-${order.orderNumber}.pdf`);
}

export function downloadConsolidatedBillPdf(bill: ConsolidatedBill, restaurant: Restaurant): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(restaurant.name, 44, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (restaurant.address) {
    doc.text(restaurant.address, 44, y);
    y += 14;
  }
  if (restaurant.phone || restaurant.email) {
    doc.text([restaurant.phone, restaurant.email].filter(Boolean).join('  |  '), 44, y);
    y += 18;
  }

  doc.setDrawColor(210);
  doc.line(44, y, pageWidth - 44, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`Consolidated Table Bill · ${bill.billNumber}`, 44, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Table ${bill.tableNumber}`, pageWidth - 44, y, { align: 'right' });
  y += 16;

  doc.text(`Session ID: ${bill.sessionCode}`, 44, y);
  doc.text(`Status: ${bill.status.toUpperCase()}`, pageWidth - 44, y, { align: 'right' });
  y += 14;
  doc.text(`Generated: ${formatTimestamp(bill.updatedAt || bill.createdAt, restaurant.timezone)}`, 44, y);
  if (bill.paymentMethod) {
    doc.text(
      `Method: ${bill.paymentMethod === 'card_offline' ? 'CARD' : bill.paymentMethod.toUpperCase()}`,
      pageWidth - 44,
      y,
      { align: 'right' },
    );
  }
  y += 24;

  // Individual Orders Breakdown
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Included Orders (${bill.orderSummaries.length})`, 44, y);
  y += 12;

  doc.setFillColor(245, 243, 238);
  doc.rect(44, y - 10, pageWidth - 88, 20, 'F');
  doc.text('Order ID', 52, y + 4);
  doc.text('Items', 180, y + 4);
  doc.text('Amount', pageWidth - 52, y + 4, { align: 'right' });
  y += 20;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const ord of bill.orderSummaries) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    doc.text(ord.orderNumber, 52, y);
    doc.text(ord.itemSummary.slice(0, 52), 180, y);
    doc.text(formatCurrency(ord.totalAmount, restaurant.currency), pageWidth - 52, y, { align: 'right' });
    y += 16;
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Combined Itemized Details', 44, y);
  y += 12;

  doc.setFillColor(245, 243, 238);
  doc.rect(44, y - 10, pageWidth - 88, 20, 'F');
  doc.text('Item', 52, y + 4);
  doc.text('Qty', pageWidth - 190, y + 4, { align: 'right' });
  doc.text('Unit', pageWidth - 120, y + 4, { align: 'right' });
  doc.text('Total', pageWidth - 52, y + 4, { align: 'right' });
  y += 20;

  doc.setFont('helvetica', 'normal');
  for (const item of bill.items) {
    if (y > 720) {
      doc.addPage();
      y = 48;
    }
    const foodTag =
      item.foodType === 'veg'
        ? '[Veg]'
        : item.foodType === 'nonVeg'
          ? '[Non-Veg]'
          : '[Unclassified]';
    const label = [
      foodTag,
      item.name,
      item.selectedVariant ? `(${item.selectedVariant.name})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    doc.text(label.slice(0, 52), 52, y);
    doc.text(String(item.quantity), pageWidth - 190, y, { align: 'right' });
    doc.text(formatCurrency(item.unitPrice, restaurant.currency), pageWidth - 120, y, { align: 'right' });
    doc.text(formatCurrency(item.lineTotal, restaurant.currency), pageWidth - 52, y, { align: 'right' });
    y += 16;

    if (item.selectedAddons.length > 0) {
      doc.setFontSize(8.5);
      doc.setTextColor(100);
      doc.text(`+ ${item.selectedAddons.map((a) => a.name).join(', ')}`, 60, y);
      doc.setFontSize(9.5);
      doc.setTextColor(0);
      y += 14;
    }
  }

  y += 8;
  doc.line(44, y, pageWidth - 44, y);
  y += 20;

  const rightLabelX = pageWidth - 190;
  const rightValueX = pageWidth - 52;

  doc.text('Subtotal', rightLabelX, y);
  doc.text(formatCurrency(bill.subtotal, restaurant.currency), rightValueX, y, { align: 'right' });
  y += 16;

  if (bill.discountAmount > 0) {
    doc.text('Discounts', rightLabelX, y);
    doc.text(`-${formatCurrency(bill.discountAmount, restaurant.currency)}`, rightValueX, y, { align: 'right' });
    y += 16;
  }

  if (bill.gstAmount > 0) {
    doc.text(`GST (${bill.gstRateSnapshot}%)`, rightLabelX, y);
    doc.text(formatCurrency(bill.gstAmount, restaurant.currency), rightValueX, y, { align: 'right' });
    y += 16;
  }

  if (bill.serviceChargeAmount > 0) {
    doc.text(`Service Charge (${bill.serviceChargeRateSnapshot}%)`, rightLabelX, y);
    doc.text(formatCurrency(bill.serviceChargeAmount, restaurant.currency), rightValueX, y, { align: 'right' });
    y += 16;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Final Payable Total', rightLabelX, y);
  doc.text(formatCurrency(bill.totalAmount, restaurant.currency), rightValueX, y, { align: 'right' });
  y += 28;

  if (bill.paidAt) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(70);
    doc.text(
      `Paid on ${formatTimestamp(bill.paidAt, restaurant.timezone)}${bill.paidByName ? ` · Verified by ${bill.paidByName}` : ''}`,
      44,
      y,
    );
    y += 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text('Thank you for dining with us.', pageWidth / 2, y, { align: 'center' });

  doc.save(`consolidated-bill-${bill.billNumber}.pdf`);
}

