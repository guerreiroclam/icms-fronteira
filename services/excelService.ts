
import * as XLSX from 'xlsx';
import { AnnualReport } from '../types';

export function exportAnnualToExcel(reports: AnnualReport[]) {
  const workbook = XLSX.utils.book_new();

  reports.forEach(report => {
    // Cell-by-cell approach for formatting
    const ws: XLSX.WorkSheet = {};
    const range = { s: { c: 0, r: 0 }, e: { c: report.ufs.length + 1, r: 15 } };
    ws['!ref'] = XLSX.utils.encode_range(range);

    // Accounting Number Format: R$ #.##0,00; Zero as "-"
    const accountingFmt = '_-"R$ "* #.##0,00_-;-"R$ "* #.##0,00_-;_-"R$ "* "-"_-;_-@_-';

    // 1. Header Information (Line 1: Row 0)
    // A1: IE
    ws[XLSX.utils.encode_cell({ r: 0, c: 0 })] = { v: `IE: ${report.ie}`, t: 's' };
    // B1: Razão Social (merge across the rest)
    ws[XLSX.utils.encode_cell({ r: 0, c: 1 })] = { v: `Razão Social: ${report.empresa} (${report.ano})`, t: 's' };
    
    // Header Merges
    ws['!merges'] = [
      { s: { r: 0, c: 1 }, e: { r: 0, c: report.ufs.length + 1 } }
    ];

    // 2. Table Header (Line 3: Row 2)
    ws[XLSX.utils.encode_cell({ r: 2, c: 0 })] = { v: 'ESTADOS', t: 's' };
    report.ufs.forEach((uf, i) => {
      ws[XLSX.utils.encode_cell({ r: 2, c: i + 1 })] = { v: uf, t: 's' };
    });
    ws[XLSX.utils.encode_cell({ r: 2, c: report.ufs.length + 1 })] = { v: 'TOTAL MÊS', t: 's' };

    // 3. Matrix Rows (Months - Rows 3 to 14)
    report.matrix.forEach((row, rIdx) => {
      const rowIndex = 3 + rIdx;
      ws[XLSX.utils.encode_cell({ r: rowIndex, c: 0 })] = { v: row.monthName, t: 's' };

      report.ufs.forEach((uf, cIdx) => {
        const val = row.values[uf] || 0;
        ws[XLSX.utils.encode_cell({ r: rowIndex, c: cIdx + 1 })] = { v: val, t: 'n', z: accountingFmt };
      });

      // Total Month Formula
      const startCell = XLSX.utils.encode_cell({ r: rowIndex, c: 1 });
      const endCell = XLSX.utils.encode_cell({ r: rowIndex, c: report.ufs.length });
      ws[XLSX.utils.encode_cell({ r: rowIndex, c: report.ufs.length + 1 })] = { 
        f: `SUM(${startCell}:${endCell})`, 
        t: 'n', 
        z: accountingFmt 
      };
    });

    // 4. Totals Row (Row 15)
    const totalsRowIndex = 15;
    ws[XLSX.utils.encode_cell({ r: totalsRowIndex, c: 0 })] = { v: 'TOTAIS', t: 's' };

    report.ufs.forEach((uf, cIdx) => {
      const colLetter = XLSX.utils.encode_col(cIdx + 1);
      ws[XLSX.utils.encode_cell({ r: totalsRowIndex, c: cIdx + 1 })] = { 
        f: `SUM(${colLetter}4:${colLetter}15)`, 
        t: 'n', 
        z: accountingFmt 
      };
    });

    // Grand Total Formula
    const totalColLetter = XLSX.utils.encode_col(report.ufs.length + 1);
    ws[XLSX.utils.encode_cell({ r: totalsRowIndex, c: report.ufs.length + 1 })] = { 
      f: `SUM(${totalColLetter}4:${totalColLetter}15)`, 
      t: 'n', 
      z: accountingFmt 
    };

    // Auto-size columns
    const wscols = [{ wch: 20 }]; // Month column
    report.ufs.forEach(() => wscols.push({ wch: 15 }));
    wscols.push({ wch: 20 });
    ws['!cols'] = wscols;

    // Freeze panes
    ws['!freeze'] = { xSplit: 1, ySplit: 3, topLeftCell: 'B4', activePane: 'bottomRight', state: 'frozen' };

    // Sheet Name: "IE - Resumed Name (Year)"
    // We include the year to ensure Empresa + IE + Ano = UM relatório apenas (one unique sheet per key)
    const resumedName = report.empresa.split(' ')[0].substring(0, 10).toUpperCase();
    const sheetName = `${report.ie} - ${resumedName} (${report.ano})`.substring(0, 31).replace(/[\[\]\*\?\/\\]/g, '');
    XLSX.utils.book_append_sheet(workbook, ws, sheetName);
  });

  XLSX.writeFile(workbook, "Relatorio_ICMS_Fronteira_ANUAL.xlsx");
}
