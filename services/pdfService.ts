
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AnnualReport } from '../types';

// The manual module augmentation for 'jspdf' was removed because it often causes 
// "module not found" errors in certain TypeScript configurations. 
// Using the functional 'autoTable(doc, options)' approach is the standard way 
// to avoid prototype extension issues.

const formatAccounting = (val: number) => {
  if (val === 0) return 'R$ -';
  return new Intl.NumberFormat('pt-BR', { 
    style: 'currency', 
    currency: 'BRL',
    minimumFractionDigits: 2 
  }).format(val);
};

export function exportAnnualToPdf(reports: AnnualReport[]) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  reports.forEach((report, index) => {
    if (index > 0) {
      doc.addPage();
    }

    // --- Header Section ---
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`IE: ${report.ie}`, 14, 15);
    
    doc.setFontSize(12);
    doc.text(`Razão Social: ${report.empresa} (${report.ano})`, 14, 22);
    
    // --- Table Preparation ---
    const headers = [['ESTADOS', ...report.ufs, 'TOTAL MÊS']];
    
    const body = report.matrix.map(row => {
      const rowData: any[] = [row.monthName];
      report.ufs.forEach(uf => {
        rowData.push(formatAccounting(row.values[uf] || 0));
      });
      rowData.push(formatAccounting(row.totalRow));
      return rowData;
    });

    // Add Totals Row
    const totalsRow: any[] = ['TOTAIS'];
    report.ufs.forEach(uf => {
      totalsRow.push(formatAccounting(report.columnTotals[uf]));
    });
    totalsRow.push(formatAccounting(report.grandTotal));
    body.push(totalsRow);

    // --- Generate Table ---
    // Using autoTable as a standalone function to ensure TypeScript compatibility
    autoTable(doc, {
      head: headers,
      body: body,
      startY: 30,
      theme: 'grid',
      styles: {
        fontSize: 7,
        cellPadding: 2,
        font: 'helvetica',
        valign: 'middle'
      },
      headStyles: {
        fillColor: [240, 240, 240],
        textColor: [50, 50, 50],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'left' },
        // All values right aligned
        ...Object.fromEntries(
            [...Array(report.ufs.length + 1)].map((_, i) => [i + 1, { halign: 'right' }])
        )
      },
      didParseCell: function(data: any) {
        // Special styling for the Totals Row (last row)
        if (data.row.index === body.length - 1) {
          data.cell.styles.fontStyle = 'bold';
          if (data.column.index === report.ufs.length + 1) {
            data.cell.styles.fillColor = [220, 235, 255]; // Light blue for final total
          }
        }
        // Special styling for the Total Month column (last column)
        if (data.column.index === report.ufs.length + 1) {
            data.cell.styles.fontStyle = 'bold';
        }
      },
      margin: { left: 14, right: 14 }
    });

    // Add footer info per page
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Relatório Gerado em: ${new Date().toLocaleDateString('pt-BR')} - Página ${index + 1}`,
      14,
      doc.internal.pageSize.height - 10
    );
  });

  doc.save("Relatorio_ICMS_Fronteira_ANUAL.pdf");
}
