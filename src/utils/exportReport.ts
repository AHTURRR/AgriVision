import jsPDF from 'jspdf';
import { DiagnosisRecord, User } from '../types';

export function exportDiagnosesToCSV(records: DiagnosisRecord[], user?: User | null) {
  const headers = [
    'ID Diagnosis',
    'Tanggal & Waktu',
    'Penyakit Terdeteksi',
    'Nama Latin',
    'Kategori',
    'Akurasi AI (%)',
    'Status',
    'Catatan Pengobatan',
    'Petani / Pengguna',
  ];

  const rows = records.map((r) => {
    const confidence =
      r.confidence_score !== undefined && r.confidence_score !== null
        ? Math.round(r.confidence_score <= 1 ? r.confidence_score * 100 : r.confidence_score)
        : '-';

    return [
      `"${r.id}"`,
      `"${r.created_at}"`,
      `"${(r.disease_name || 'Tidak Terdeteksi').replace(/"/g, '""')}"`,
      `"${(r.latin_name || '-').replace(/"/g, '""')}"`,
      `"${(r.category || '-').replace(/"/g, '""')}"`,
      confidence,
      `"${r.status}"`,
      `"${(r.treatment_notes || '-').replace(/"/g, '""')}"`,
      `"${(user?.name || 'Petani').replace(/"/g, '""')}"`,
    ];
  });

  const csvContent =
    'data:text/csv;charset=utf-8,\uFEFF' +
    [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute(
    'download',
    `AgriVision_Riwayat_Diagnosis_${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportDiagnosesToPDF(records: DiagnosisRecord[], user?: User | null) {
  try {
    const doc = new jsPDF('p', 'mm', 'a4');
    let y = 16;

    // Header Background
    doc.setFillColor(20, 83, 45); // #14532D
    doc.rect(0, 0, 210, 28, 'F');

    // Title
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('AGRIVISION — LAPORAN DIAGNOSIS PENYAKIT TANAMAN', 14, 13);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(220, 252, 231);
    doc.text(
      `Dicetak pada: ${new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })} | Pengguna: ${user?.name || 'Petani'} | Lokasi: ${user?.location || 'Indonesia'}`,
      14,
      21
    );

    y = 36;

    // Section 1: Summary Stats
    doc.setTextColor(31, 41, 55);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('1. Ringkasan Hasil Pemeriksaan', 14, y);

    y += 6;
    doc.setFillColor(240, 253, 244); // #F0FDF4
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, y, 182, 18, 3, 3, 'FD');

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Total Pemeriksaan:', 18, y + 7);
    doc.text('Status Pemeriksaan:', 80, y + 7);
    doc.text('Engine AI:', 140, y + 7);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(20, 83, 45);
    doc.text(`${records.length} Sampel Daun`, 18, y + 13);
    const completedCount = records.filter((r) => r.status === 'completed').length;
    doc.text(`${completedCount} Selesai dianalisis`, 80, y + 13);
    const engineLabel = records[0]?.ai_provider
      ? `${records[0].ai_provider} (${records[0].ai_model_version || 'yolo-cv'})`
      : 'AgriVision YOLO CV';
    doc.text(engineLabel, 140, y + 13);

    y += 26;

    // Section 2: Table Records
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(31, 41, 55);
    doc.text('2. Daftar Rincian Diagnosis', 14, y);

    y += 6;
    doc.setFillColor(20, 83, 45);
    doc.rect(14, y, 182, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('No', 16, y + 4.5);
    doc.text('Tanggal', 26, y + 4.5);
    doc.text('Hasil Deteksi Penyakit', 55, y + 4.5);
    doc.text('Nama Latin', 110, y + 4.5);
    doc.text('Akurasi', 150, y + 4.5);
    doc.text('Status', 172, y + 4.5);

    y += 7;
    doc.setFont('helvetica', 'normal');

    records.slice(0, 12).forEach((item, index) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }

      doc.setFillColor(index % 2 === 0 ? 255 : 248, index % 2 === 0 ? 255 : 250, index % 2 === 0 ? 255 : 252);
      doc.rect(14, y, 182, 7, 'F');

      doc.setTextColor(31, 41, 55);
      doc.setFontSize(7.5);
      doc.text(String(index + 1), 16, y + 4.5);
      doc.text(item.created_at ? item.created_at.slice(0, 10) : '-', 26, y + 4.5);

      const dName = item.disease_name || (item.status === 'completed' ? 'Tanaman Sehat' : 'Proses AI');
      doc.text(dName.slice(0, 30), 55, y + 4.5);

      const lName = item.latin_name || '-';
      doc.text(lName.slice(0, 24), 110, y + 4.5);

      const conf =
        item.confidence_score !== undefined && item.confidence_score !== null
          ? `${Math.round(item.confidence_score <= 1 ? item.confidence_score * 100 : item.confidence_score)}%`
          : '-';
      doc.text(conf, 150, y + 4.5);

      doc.text(item.status === 'completed' ? 'Selesai' : String(item.status || 'Selesai'), 172, y + 4.5);

      y += 7;
    });

    // Footer notice
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Dokumen ini dihasilkan secara otomatis melalui aplikasi AgriVision AI Plant Health Platform.',
      14,
      288
    );

    doc.save(`AgriVision_Laporan_${new Date().toISOString().slice(0, 10)}.pdf`);
  } catch (err) {
    console.error('PDF generation error, fallback to print:', err);
    window.print();
  }
}

export const exportToCSV = (records: any, _telemetries?: any, user?: any) =>
  exportDiagnosesToCSV(records, user);

export const exportToPDF = (records: any, _telemetries?: any, user?: any) =>
  exportDiagnosesToPDF(records, user);

