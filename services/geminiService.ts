
import { GoogleGenAI, Type } from "@google/genai";
import { RawExtratoData } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    razaoSocial: { type: Type.STRING, description: "Nome da empresa (Razão Social)" },
    cnpj: { type: Type.STRING, description: "CNPJ da empresa" },
    inscricaoEstadual: { type: Type.STRING, description: "Inscrição Estadual" },
    mes: { type: Type.STRING, description: "Mês do período fiscal (MM)" },
    ano: { type: Type.STRING, description: "Ano do período fiscal (YYYY)" },
    itens: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          uf: { type: Type.STRING, description: "Sigla do estado (UF), ex: SP, SC, RJ" },
          valor: { type: Type.NUMBER, description: "Valor extraído EXCLUSIVAMENTE da coluna VALOR DA NF" }
        },
        required: ["uf", "valor"]
      }
    }
  },
  required: ["razaoSocial", "cnpj", "inscricaoEstadual", "mes", "ano", "itens"]
};

export async function extractDataFromPdf(file: File): Promise<RawExtratoData> {
  // Convert File to Base64
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "application/pdf",
              data: base64Data
            }
          },
          {
            text: `REGRA ABSOLUTA DE EXTRAÇÃO DE VALORES:
            1. Localize a coluna chamada "VALOR DA NF".
            2. Extraia EXCLUSIVAMENTE os valores desta coluna.
            3. IGNORE COMPLETAMENTE as seguintes colunas de ICMS:
               - ICMS DEVIDO
               - ICMS A RECOLHER
               - ICMS REG. DÉB
               - ICMS AUTUADO
               - ICMS SOB MANDADO
               - ICMS ANISTIADO
               - ICMS PAGO
            4. VALIDAÇÃO: O "VALOR DA NF" é sempre substancialmente MAIOR que o valor do ICMS. Se houver dúvida entre dois valores na mesma linha, escolha sempre o MAIOR.
            5. FILTRO: Se um valor parecer ser apenas o imposto (muito baixo, ex: menos de 5% do valor total da nota comum), DESCARTE-O.
            6. Extraia também: Razão Social, CNPJ, Inscrição Estadual e Período Fiscal (Mês/Ano).
            Converta valores monetários brasileiros (ex: 1.234,56) para formato decimal (1234.56).`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: EXTRACTION_SCHEMA
    }
  });

  const text = response.text;
  if (!text) throw new Error("Não foi possível extrair dados do PDF.");
  
  return JSON.parse(text) as RawExtratoData;
}
