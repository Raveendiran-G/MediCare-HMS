import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';

function safeDate(d?: string | Date | null): string {
  if (!d) return '—';
  const parsed = new Date(d);
  return isNaN(parsed.getTime()) ? String(d) : format(parsed, 'dd MMM yyyy');
}

function drawHospitalHeader(doc: jsPDF, hospitalName: string, subtitle: string, docLabel: string) {
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, 210, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(hospitalName || 'MediCare Multi-Specialty Hospital', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle || '42 Healthcare Avenue, Bengaluru · +91 80 4120 8800', 14, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(docLabel, 196, 15, { align: 'right' });
  doc.setTextColor(15, 23, 42);
}

export function generateInvoicePDF(invoice: any, hospital?: any) {
  const doc = new jsPDF();
  const hName = hospital?.hospitalName || 'MediCare Multi-Specialty Hospital';
  const hAddr = hospital?.address ? `${hospital.address} · ${hospital.phone || ''}` : '42 Healthcare Avenue, Bengaluru · +91 80 4120 8800';
  const cur = 'INR ';

  drawHospitalHeader(doc, hName, hAddr, 'TAX INVOICE');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice Number: ${invoice.invoiceId}`, 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice Date: ${safeDate(invoice.invoiceDate)}`, 14, 42);
  doc.text(`Payment Status: ${invoice.paymentStatus}`, 14, 48);

  doc.setFont('helvetica', 'bold');
  doc.text('Billed To:', 125, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.patientName || invoice.patient?.fullName || 'Patient', 125, 42);
  doc.text(`Patient ID: ${invoice.patientCode || invoice.patient?.patientId || '—'}`, 125, 48);
  if (invoice.patientPhone || invoice.patient?.phone) {
    doc.text(`Phone: ${invoice.patientPhone || invoice.patient?.phone}`, 125, 54);
  }

  autoTable(doc, {
    startY: 62,
    head: [['Category', 'Description', 'Qty', 'Unit Price', 'Amount']],
    body: (invoice.items || []).map((it: any) => [
      it.category,
      it.description,
      String(it.quantity),
      `${cur}${Number(it.unitPrice).toFixed(2)}`,
      `${cur}${Number(it.amount).toFixed(2)}`,
    ]),
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;
  doc.setFontSize(10);
  doc.text(`Subtotal: ${cur}${Number(invoice.subtotal).toFixed(2)}`, 196, finalY, { align: 'right' });
  doc.text(`Discount: -${cur}${Number(invoice.discount || 0).toFixed(2)}`, 196, finalY + 6, { align: 'right' });
  doc.text(`Tax (${invoice.taxRate ?? 5}%): ${cur}${Number(invoice.tax || 0).toFixed(2)}`, 196, finalY + 12, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total Amount: ${cur}${Number(invoice.totalAmount).toFixed(2)}`, 196, finalY + 20, { align: 'right' });
  doc.setTextColor(22, 163, 74);
  doc.text(`Amount Paid: ${cur}${Number(invoice.paidAmount || 0).toFixed(2)}`, 196, finalY + 27, { align: 'right' });
  doc.setTextColor(220, 38, 38);
  doc.text(`Outstanding Balance: ${cur}${Number(invoice.balanceAmount || 0).toFixed(2)}`, 196, finalY + 34, { align: 'right' });

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  if (invoice.payments?.length) {
    const methods = [...new Set(invoice.payments.map((p: any) => p.paymentMethod))].join(', ');
    doc.text(`Payment Method(s): ${methods}`, 14, finalY + 20);
  }
  doc.text('This is a computer-generated hospital invoice from MediCare HMS.', 14, 282);

  doc.save(`${invoice.invoiceId}.pdf`);
}

export function generatePrescriptionPDF(rx: any, hospital?: any) {
  const doc = new jsPDF();
  drawHospitalHeader(
    doc,
    hospital?.hospitalName || 'MediCare Multi-Specialty Hospital',
    hospital?.address || '42 Healthcare Avenue, Bengaluru · +91 80 4120 8800',
    'DIGITAL PRESCRIPTION'
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Prescription ID: ${rx.prescriptionId}`, 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${safeDate(rx.prescriptionDate)}`, 14, 42);
  doc.text(`Patient: ${rx.patientName} (${rx.patientCode || '—'})`, 14, 48);

  doc.setFont('helvetica', 'bold');
  doc.text(`Prescribing Physician: ${rx.doctorName}`, 115, 36);
  doc.setFont('helvetica', 'normal');
  if (rx.doctorQualification) doc.text(rx.doctorQualification, 115, 42);
  if (rx.doctorSpecialization) doc.text(rx.doctorSpecialization, 115, 48);

  doc.setFillColor(248, 250, 252);
  doc.rect(14, 55, 182, 14, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('Diagnosis:', 18, 63);
  doc.setFont('helvetica', 'normal');
  doc.text(rx.diagnosis || '—', 42, 63);

  autoTable(doc, {
    startY: 75,
    head: [['Medicine Name', 'Dosage', 'Frequency', 'Duration', 'Instructions']],
    body: (rx.medicines || []).map((m: any) => [
      m.medicineName,
      m.dosage,
      m.frequency,
      m.duration,
      m.instructions || '—',
    ]),
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 3 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.text('Clinical Advice & Instructions:', 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.text(rx.instructions || 'Take medications as prescribed. Contact hospital if adverse symptoms occur.', 14, finalY + 6, {
    maxWidth: 180,
  });

  if (rx.followUpDate) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Follow-up Visit: ${safeDate(rx.followUpDate)}`, 14, finalY + 20);
  }

  doc.line(140, 255, 195, 255);
  doc.setFontSize(9);
  doc.text(rx.doctorName || 'Authorized Physician', 167, 261, { align: 'center' });
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('Verified Digital Prescription — MediCare HMS', 14, 282);

  doc.save(`${rx.prescriptionId}.pdf`);
}

export function generateLabReportPDF(test: any, report: any, hospital?: any) {
  const doc = new jsPDF();
  drawHospitalHeader(
    doc,
    hospital?.hospitalName || 'MediCare Diagnostic Laboratory',
    hospital?.address || 'NABL Compliant Clinical Laboratory · Bengaluru',
    'LABORATORY REPORT'
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Report ID: ${report.reportId}`, 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Test Order ID: ${test.testId}`, 14, 42);
  doc.text(`Report Date: ${safeDate(report.reportDate)}`, 14, 48);

  doc.setFont('helvetica', 'bold');
  doc.text(`Patient: ${test.patientName} (${test.patientCode || '—'})`, 115, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Referred By: ${test.doctorName || '—'}`, 115, 42);
  doc.text(`Status: ${report.isApproved ? 'Approved & Published' : 'Pending Approval'}`, 115, 48);

  autoTable(doc, {
    startY: 58,
    head: [['Test Name', 'Category', 'Observed Result', 'Reference Range']],
    body: [[test.testName, test.testCategory, report.result, report.referenceRange || 'Standard clinical range']],
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 4 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFont('helvetica', 'bold');
  doc.text('Clinical Interpretation:', 14, finalY);
  doc.setFont('helvetica', 'normal');
  doc.text(report.interpretation || 'Correlate clinically with patient presentation.', 14, finalY + 6, { maxWidth: 180 });

  if (report.isApproved) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Approved By: ${report.approvedByName || 'Authorized Pathologist'}`, 14, finalY + 26);
    doc.setFont('helvetica', 'normal');
    doc.text(`Approved At: ${safeDate(report.approvedAt)}`, 14, finalY + 32);
  }

  doc.save(`${report.reportId}.pdf`);
}

export function generateDischargeSummaryPDF(adm: any, hospital?: any) {
  const doc = new jsPDF();
  drawHospitalHeader(
    doc,
    hospital?.hospitalName || 'MediCare Multi-Specialty Hospital',
    hospital?.address || 'Inpatient Department · Bengaluru',
    'DISCHARGE SUMMARY'
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Admission ID: ${adm.admissionId}`, 14, 36);
  doc.setFont('helvetica', 'normal');
  doc.text(`Patient: ${adm.patientName} (${adm.patientCode || '—'})`, 14, 42);
  doc.text(`Attending Doctor: ${adm.doctorName}`, 14, 48);

  doc.text(`Ward / Bed: ${adm.wardName} / ${adm.bedNumber}`, 115, 36);
  doc.text(`Admitted: ${safeDate(adm.admissionDate)}`, 115, 42);
  doc.text(`Discharged: ${safeDate(adm.dischargeDate)}`, 115, 48);

  doc.setFont('helvetica', 'bold');
  doc.text('Primary Diagnosis:', 14, 60);
  doc.setFont('helvetica', 'normal');
  doc.text(adm.diagnosis || '—', 14, 66, { maxWidth: 180 });

  doc.setFont('helvetica', 'bold');
  doc.text('Course in Hospital & Treatment:', 14, 80);
  doc.setFont('helvetica', 'normal');
  doc.text(adm.treatmentNotes || 'Managed per inpatient clinical protocol.', 14, 86, { maxWidth: 180 });

  doc.setFont('helvetica', 'bold');
  doc.text('Discharge Summary & Follow-up Advice:', 14, 108);
  doc.setFont('helvetica', 'normal');
  doc.text(adm.dischargeSummary || 'Discharged in stable condition.', 14, 114, { maxWidth: 180 });

  doc.save(`${adm.admissionId}_Discharge_Summary.pdf`);
}

export function exportTableToPDF(title: string, columns: string[], rows: (string | number)[][], filename: string) {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait' });
  drawHospitalHeader(doc, 'MediCare HMS Analytics', `Generated ${format(new Date(), 'dd MMM yyyy HH:mm')}`, title.toUpperCase());

  autoTable(doc, {
    startY: 34,
    head: [columns],
    body: rows.map((r) => r.map((cell) => String(cell ?? ''))),
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  doc.save(`${filename}.pdf`);
}

export function exportToCSV(columns: string[], rows: (string | number)[][], filename: string) {
  const escapeCsv = (val: any) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [columns.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
