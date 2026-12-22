import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 14 * 1024 * 1024; // ~10 MB raw per file

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const REVIEW_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sheetExamCode: {
      type: ['string', 'null'],
      description:
        'Código único de 5 caracteres alfanuméricos impreso en la foto de la hoja de alveolos (por ejemplo, junto a "ID:"). Null si no es visible o legible.',
    },
    pdfExamCode: {
      type: ['string', 'null'],
      description:
        'Código único de 5 caracteres alfanuméricos impreso en la carátula o pie de página del PDF del examen (por ejemplo, junto a "ID:"). Null si no existe.',
    },
    studentName: {
      type: ['string', 'null'],
      description: 'Nombre del estudiante escrito en la hoja de alveolos, si es legible.',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: {
            type: 'integer',
            description: 'Número de reactivo (1, 2, 3...).',
          },
          points: {
            type: ['number', 'null'],
            description: 'Puntaje indicado para el reactivo en el PDF del examen.',
          },
          isOpenEnded: {
            type: 'boolean',
            description:
              'True si el reactivo dice "Abierta" en la hoja de alveolos o "Respuesta abierta" en el PDF del examen.',
          },
          statementSummary: {
            type: 'string',
            description: 'Resumen breve en español del enunciado o expresión matemática del reactivo.',
          },
          detectedMark: {
            type: ['string', 'null'],
            description:
              'Alveolo rellenado en la foto: "A", "B", "C", "D", "E", "blank" (ninguno marcado), "multiple" (dos o más marcados), o null (si es pregunta abierta o ilegible).',
          },
          correctOption: {
            type: ['string', 'null'],
            description:
              'Para reactivos de opción múltiple, la letra correcta ("A"-"E") resuelta a partir del PDF del examen. Null si es pregunta abierta o no puede resolverse con certeza.',
          },
          correctAnswerText: {
            type: ['string', 'null'],
            description:
              'Para reactivos de opción múltiple, el valor/texto de la respuesta correcta. Para abiertas, null.',
          },
        },
        required: [
          'number',
          'points',
          'isOpenEnded',
          'statementSummary',
          'detectedMark',
          'correctOption',
          'correctAnswerText',
        ],
      },
    },
    notes: {
      type: ['string', 'null'],
      description: 'Observación breve sobre legibilidad o coincidencias de la foto y el PDF, si aplica.',
    },
  },
  required: ['sheetExamCode', 'pdfExamCode', 'studentName', 'questions', 'notes'],
};

const SYSTEM_INSTRUCTION = [
  'Eres un corrector preciso de exámenes de matemáticas impresos en español creados con Atenea.',
  'Recibirás dos archivos:',
  '1) Una fotografía de la hoja de respuestas de alveolos del estudiante.',
  '2) El PDF del examen aplicado al estudiante.',
  'Tu tarea es:',
  '- Extraer el código único de 5 caracteres (formato "ID: XXXXX") visible en la foto de la hoja de alveolos (sheetExamCode) y el impreso en el PDF del examen (pdfExamCode).',
  '- Extraer el nombre del estudiante si aparece escrito en la hoja de alveolos.',
  '- Para cada reactivo 1..N del examen:',
  '  * Detectar si es pregunta abierta ("Abierta" en la hoja de alveolos o "Respuesta abierta" en el PDF). Si es pregunta abierta, devuelve isOpenEnded: true, detectedMark: null, correctOption: null, correctAnswerText: null. NO la califiques.',
  '  * Si es de opción múltiple, lee con cuidado qué alveolo está completamente rellenado en la foto ("A", "B", "C", "D", "E"). Si ninguno está marcado usa "blank"; si hay dos o más marcados en la misma fila usa "multiple".',
  '  * Resuelve el ejercicio matemático del PDF con rigor para indicar correctOption y correctAnswerText.',
  'Responde únicamente con JSON válido siguiendo el esquema solicitado.',
].join('\n');

function stripDataUrlPrefix(input: string): string {
  const idx = input.indexOf(';base64,');
  if (idx !== -1) return input.slice(idx + 8);
  return input;
}

function isValidBase64(value: string): boolean {
  return /^[A-Za-z0-9+/=\s]+$/.test(value);
}

const app = express();
app.use(express.json({ limit: '25mb' }));

app.post('/api/review/grade', async (req, res) => {
  try {
    const body = req.body as {
      sheetImageBase64?: unknown;
      sheetImageMime?: unknown;
      examPdfBase64?: unknown;
      examTitle?: unknown;
      questionCount?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }

    const rawImage = typeof body.sheetImageBase64 === 'string' ? stripDataUrlPrefix(body.sheetImageBase64).trim() : '';
    const imageMime = typeof body.sheetImageMime === 'string' ? body.sheetImageMime.trim().toLowerCase() : '';
    const rawPdf = typeof body.examPdfBase64 === 'string' ? stripDataUrlPrefix(body.examPdfBase64).trim() : '';
    const examTitle = typeof body.examTitle === 'string' ? body.examTitle.trim().slice(0, 120) : '';
    const questionCount =
      typeof body.questionCount === 'number' && Number.isFinite(body.questionCount) && body.questionCount > 0
        ? Math.min(200, Math.round(body.questionCount))
        : null;

    if (!rawImage || !ALLOWED_IMAGE_MIMES.has(imageMime)) {
      res.status(400).json({
        error: 'Adjunta una fotografía válida de la hoja de alveolos (PNG, JPG o WEBP).',
      });
      return;
    }

    if (!rawPdf) {
      res.status(400).json({
        error: 'Adjunta el archivo PDF del examen aplicado.',
      });
      return;
    }

    if (rawImage.length > MAX_BASE64_BYTES || rawPdf.length > MAX_BASE64_BYTES) {
      res.status(413).json({
        error: 'Uno de los archivos supera el tamaño máximo permitido (10 MB).',
      });
      return;
    }

    if (!isValidBase64(rawImage) || !isValidBase64(rawPdf)) {
      res.status(400).json({ error: 'Formato de archivo inválido.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'El servicio de revisión no está configurado todavía en el servidor.',
      });
      return;
    }

    const hintLines = [
      'Analiza la fotografía de la hoja de alveolos y el PDF del examen aplicado.',
      examTitle ? `Título de referencia en Atenea: ${examTitle}.` : '',
      questionCount ? `Número de reactivos esperados en el examen: ${questionCount}.` : '',
      'Devuelve el JSON exacto con los códigos ID de 5 caracteres, las marcas detectadas y las respuestas correctas de opción múltiple (dejando abiertas sin calificar).',
    ].filter(Boolean);

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
      input: [
        {
          type: 'image',
          mime_type: imageMime,
          data: rawImage,
        },
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: rawPdf,
        },
        {
          type: 'text',
          text: hintLines.join('\n'),
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: REVIEW_RESPONSE_SCHEMA,
      },
    });

    const outputText = interaction.output_text;
    if (!outputText) {
      res.status(502).json({
        error: 'No se recibió una respuesta de análisis válida. Inténtalo de nuevo.',
      });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(outputText) as Record<string, unknown>;
    } catch {
      res.status(502).json({
        error: 'El análisis devolvió un formato inesperado. Intenta con una foto más nítida.',
      });
      return;
    }

    res.json(parsed);
  } catch (err) {
    console.error('Error en /api/review/grade:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Ocurrió un error al revisar la hoja de respuestas.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws-when-hmr-off',
          transform(code, id) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled: WebSocket connection skipped */'
              );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Atenea server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Atenea server:', err);
  process.exit(1);
});
