
import React, { useState } from 'react';
import { extractDataFromPdf } from './services/geminiService';
import { exportAnnualToExcel } from './services/excelService';
import { exportAnnualToPdf } from './services/pdfService';
import { RawExtratoData, AnnualReport, MatrixRow } from './types';

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const formatAccounting = (val: number) => {
  if (val === 0) return 'R$ -';
  return new Intl.NumberFormat('pt-BR', { 
    style: 'currency', 
    currency: 'BRL',
    minimumFractionDigits: 2 
  }).format(val);
};

export default function App() {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [reports, setReports] = useState<AnnualReport[]>([]);
  const [showSuccess, setShowSuccess] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
      setReports([]);
      setShowSuccess(false);
      setProgress(0);
    }
  };

  const processFiles = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setReports([]);
    setShowSuccess(false);
    setProgress(0);

    const allExtracted: RawExtratoData[] = [];

    for (let i = 0; i < files.length; i++) {
      try {
        const data = await extractDataFromPdf(files[i]);
        allExtracted.push(data);
        setProgress(Math.round(((i + 1) / files.length) * 100));
      } catch (error) {
        console.error(`Erro ao processar arquivo ${files[i].name}`, error);
      }
    }

    // REGRA ABSOLUTA: Agrupar por CNPJ + Inscrição Estadual + Ano
    // Isso garante que múltiplos PDFs da mesma empresa no mesmo ano sejam consolidados.
    const groupedData = new Map<string, RawExtratoData[]>();

    allExtracted.forEach(item => {
      // Clean non-digits for consistency in the key
      const cleanCnpj = item.cnpj.replace(/\D/g, '');
      const cleanIe = item.inscricaoEstadual.replace(/\D/g, '');
      const key = `${cleanCnpj}-${cleanIe}-${item.ano}`;
      
      if (!groupedData.has(key)) groupedData.set(key, []);
      groupedData.get(key)!.push(item);
    });

    const finalReports: AnnualReport[] = [];

    // Gerar um relatório consolidado para cada grupo (Empresa + IE + Ano)
    groupedData.forEach((items) => {
      const first = items[0];
      // Coletar todos os estados (UFs) únicos de TODOS os PDFs desse grupo
      const ufs = Array.from(new Set(items.flatMap(i => i.itens.map(it => it.uf.toUpperCase())))).sort();
      
      const matrix: MatrixRow[] = MONTH_NAMES.map((name, idx) => {
        const monthNum = idx + 1;
        const monthStr = monthNum.toString().padStart(2, '0');
        // Filtrar lançamentos de todos os PDFs desse grupo para este mês específico
        const monthDataFromAllFiles = items.filter(i => i.mes === monthStr);
        
        const values: { [uf: string]: number } = {};
        ufs.forEach(uf => {
          // Somar valores de todos os PDFs para esta UF no mês selecionado
          values[uf] = monthDataFromAllFiles.reduce((acc, fileData) => {
            const ufTotalInFile = fileData.itens
              .filter(it => it.uf.toUpperCase() === uf)
              .reduce((sum, item) => sum + item.valor, 0);
            return acc + ufTotalInFile;
          }, 0);
        });

        const totalRow = Object.values(values).reduce((a, b) => a + b, 0);

        return {
          monthIndex: idx,
          monthName: name,
          values,
          totalRow
        };
      });

      const columnTotals: { [uf: string]: number } = {};
      ufs.forEach(uf => {
        columnTotals[uf] = matrix.reduce((acc, curr) => acc + (curr.values[uf] || 0), 0);
      });

      const grandTotal = Object.values(columnTotals).reduce((a, b) => a + b, 0);

      finalReports.push({
        empresa: first.razaoSocial,
        cnpj: first.cnpj,
        ie: first.inscricaoEstadual,
        ano: first.ano,
        ufs,
        matrix,
        columnTotals,
        grandTotal
      });
    });

    setReports(finalReports);
    setProcessing(false);
    setShowSuccess(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <header className="bg-slate-900 text-white shadow-xl p-6 sticky top-0 z-50">
        <div className="max-w-[1500px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-blue-600 p-2.5 rounded-xl">
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tighter uppercase mb-0">ICMS Fronteira</h1>
              <p className="text-slate-400 text-[10px] font-bold tracking-[0.2em] uppercase leading-none">Matriz Anual Automática</p>
            </div>
          </div>
          <div className="flex gap-3">
            {reports.length > 0 && (
              <>
                <button
                  onClick={() => exportAnnualToExcel(reports)}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg active:scale-95"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Exportar Excel
                </button>
                <button
                  onClick={() => exportAnnualToPdf(reports)}
                  className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-lg active:scale-95"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                  </svg>
                  Exportar PDF
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1500px] mx-auto w-full p-4 md:p-8 space-y-8">
        {/* Upload Section */}
        <section className="bg-white rounded-2xl shadow-xl border border-slate-200 p-10">
           <div className="flex flex-col lg:flex-row items-end gap-8">
              <div className="flex-1 w-full">
                <label className="block text-xs font-black text-slate-500 mb-3 uppercase tracking-widest">Importar Extratos PDF</label>
                <input
                  type="file"
                  multiple
                  accept=".pdf"
                  onChange={handleFileChange}
                  className="block w-full text-sm text-slate-500 file:mr-6 file:py-3.5 file:px-8 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-blue-600 file:text-white hover:file:bg-blue-700 transition-all cursor-pointer border-2 border-dashed border-slate-200 rounded-xl p-3 bg-slate-50/50"
                />
              </div>
              <button
                onClick={processFiles}
                disabled={processing || files.length === 0}
                className={`w-full lg:w-auto px-12 py-4 rounded-xl font-black uppercase tracking-widest text-white transition-all shadow-xl flex items-center justify-center gap-4 ${
                  processing || files.length === 0 
                  ? 'bg-slate-300 cursor-not-allowed shadow-none' 
                  : 'bg-blue-600 hover:bg-blue-700 active:scale-95'
                }`}
              >
                {processing ? 'Processando...' : 'Gerar Relatório'}
              </button>
           </div>

           {/* Progress Indicator */}
           {processing && (
            <div className="mt-8">
              <div className="flex justify-between items-center mb-2">
                <span className="text-xs font-bold text-blue-600 uppercase tracking-widest">Processando extratos...</span>
                <span className="text-xs font-black text-slate-400">{progress}%</span>
              </div>
              <div className="h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200 shadow-inner">
                <div 
                  className="h-full bg-blue-600 transition-all duration-300 ease-out shadow-[0_0_10px_rgba(37,99,235,0.5)]" 
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
            </div>
           )}

           {showSuccess && !processing && (
            <div className="mt-8 flex items-center gap-3 text-emerald-600 bg-emerald-50 p-4 rounded-xl border border-emerald-100 animate-in fade-in duration-500">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm font-bold">Relatórios gerados com sucesso.</span>
            </div>
           )}
        </section>

        {/* Displaying separate report for each identified group (Company/Year) */}
        <div className="space-y-12">
          {reports.map((report, rIdx) => (
            <section key={rIdx} className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-500">
              <div className="bg-slate-50 border-b border-slate-200 p-8 flex flex-col md:flex-row justify-between items-start gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="bg-blue-600 text-white text-[9px] px-2 py-1 rounded font-black">CONSOLIDADO</span>
                    <h2 className="text-2xl font-black text-slate-800 leading-tight uppercase tracking-tighter">{report.empresa}</h2>
                  </div>
                  <div className="flex gap-6 text-slate-500 font-bold text-[11px] tracking-tight">
                    <span>IE: {report.ie}</span>
                    <span>CNPJ: {report.cnpj}</span>
                  </div>
                </div>
                <div className="bg-white border-2 border-slate-100 p-4 rounded-2xl shadow-sm text-center min-w-[120px]">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Ano Base</span>
                  <span className="text-3xl font-black text-blue-700 leading-none">{report.ano}</span>
                </div>
              </div>

              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100/50">
                      <th className="border-y border-r border-slate-200 px-6 py-4 text-left font-black text-slate-500 uppercase tracking-widest bg-slate-50 sticky left-0 z-10 w-44">Meses</th>
                      {report.ufs.map(uf => (
                        <th key={uf} className="border-y border-r border-slate-200 px-6 py-4 text-center font-black text-slate-500 uppercase tracking-widest min-w-[120px]">{uf}</th>
                      ))}
                      <th className="border-y border-slate-200 px-6 py-4 text-right font-black text-blue-700 uppercase tracking-widest bg-blue-50/50 w-40">Total Mensal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.matrix.map((row, mIdx) => (
                      <tr key={mIdx} className="hover:bg-slate-50 transition-colors group">
                        <td className="border-r border-slate-200 px-6 py-3 font-bold text-slate-700 bg-slate-50/20 sticky left-0 z-10 group-hover:bg-slate-100">
                          {row.monthName}
                        </td>
                        {report.ufs.map(uf => (
                          <td key={uf} className={`border-r border-slate-200 px-6 py-3 text-center font-mono ${row.values[uf] > 0 ? 'text-slate-900 font-medium' : 'text-slate-300'}`}>
                            {formatAccounting(row.values[uf])}
                          </td>
                        ))}
                        <td className="px-6 py-3 text-right font-black text-blue-800 bg-blue-50/10">
                          {formatAccounting(row.totalRow)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white border-t-4 border-blue-600">
                      <td className="px-6 py-6 font-black uppercase text-center border-r border-slate-700 sticky left-0 z-10 bg-slate-900">TOTAIS POR UF</td>
                      {report.ufs.map(uf => (
                        <td key={uf} className="px-6 py-6 text-center font-black border-r border-slate-700 text-blue-300">
                          {formatAccounting(report.columnTotals[uf])}
                        </td>
                      ))}
                      <td className="px-6 py-6 text-right bg-blue-700">
                        <span className="block text-[8px] uppercase font-bold opacity-60 leading-none mb-1">TOTAL GERAL ANUAL</span>
                        <span className="text-lg font-black">{formatAccounting(report.grandTotal)}</span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          ))}
        </div>

        {reports.length === 0 && !processing && (
          <div className="flex flex-col items-center justify-center py-40 text-center opacity-30">
            <div className="bg-white p-12 rounded-[3rem] shadow-2xl mb-8 border border-slate-100">
              <svg className="w-24 h-24 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h2 className="text-3xl font-black text-slate-800 uppercase tracking-tighter">Módulo Fiscal Anual</h2>
            <p className="text-slate-500 font-medium max-w-md mx-auto leading-relaxed mt-2">
              Importe múltiplos extratos PDF para gerar a matriz contábil anual. Suporte automático para múltiplas empresas.
            </p>
          </div>
        )}
      </main>

      <footer className="bg-slate-900 py-12 border-t-8 border-blue-600">
        <div className="max-w-[1500px] mx-auto px-8 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 bg-blue-600 rounded-lg"></div>
             <span className="text-white font-black uppercase tracking-tighter text-lg">Sistema de Relatórios ICMS</span>
          </div>
          <p className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">© 2024 Automação Fiscal Inteligente</p>
        </div>
      </footer>
    </div>
  );
}
