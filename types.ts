
export interface ExtratoItem {
  uf: string;
  valor: number;
}

export interface RawExtratoData {
  razaoSocial: string;
  cnpj: string;
  inscricaoEstadual: string;
  mes: string;
  ano: string;
  itens: ExtratoItem[];
}

export interface MatrixRow {
  monthIndex: number; // 0-11
  monthName: string;
  values: { [uf: string]: number };
  totalRow: number;
}

export interface AnnualReport {
  empresa: string;
  cnpj: string;
  ie: string;
  ano: string;
  ufs: string[];
  matrix: MatrixRow[];
  columnTotals: { [uf: string]: number };
  grandTotal: number;
}

export interface ProcessingStatus {
  fileName: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
}
