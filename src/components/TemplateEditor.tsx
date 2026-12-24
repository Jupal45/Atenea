import { useState } from 'react';
import { ArrowLeft, Check, Moon, Sun } from 'lucide-react';
import type { Exam, Template } from '../types/exam';
import type { ThemeMode } from '../lib/theme';
import { CoverEditor } from './CoverEditor';
import { QuestionEditor } from './QuestionEditor';
import { PdfDesignEditor } from './PdfDesignEditor';

interface TemplateEditorProps {
  template: Template;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdate: (next: Template) => void;
  onBack: () => void;
}

export function TemplateEditor({
  template,
  theme,
  onToggleTheme,
  onUpdate,
  onBack,
}: TemplateEditorProps) {
  const [activeTab, setActiveTab] = useState<'cover' | 'questions' | 'design'>('cover');

  const isExam = template.kind === 'exam';
  const totalPoints = isExam
    ? template.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0)
    : 0;
  const questionCount = isExam ? template.questions.length : 0;

  const patchTemplate = (patch: Partial<Template>) => {
    onUpdate({
      ...template,
      ...patch,
      updatedAt: new Date().toISOString(),
    } as Template);
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      <header className="sticky top-0 z-20 app-header">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-sm text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="font-medium">Plantillas</span>
          </button>

          {isExam && (
            <nav aria-label="Secciones de la plantilla" className="hidden sm:flex items-center gap-6 h-full">
              <button
                type="button"
                onClick={() => setActiveTab('cover')}
                aria-current={activeTab === 'cover' ? 'page' : undefined}
                className={`h-full inline-flex items-center text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'cover'
                    ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                    : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                Carátula
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('questions')}
                aria-current={activeTab === 'questions' ? 'page' : undefined}
                className={`h-full inline-flex items-center text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'questions'
                    ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                    : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                Preguntas ({questionCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('design')}
                aria-current={activeTab === 'design' ? 'page' : undefined}
                className={`h-full inline-flex items-center text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'design'
                    ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                    : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                }`}
              >
                Diseño PDF
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="app-panel p-2 inline-flex items-center justify-center text-[#18181B] dark:text-white hover:bg-zinc-100 dark:hover:bg-[#222228] transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-zinc-200" /> : <Moon className="w-3.5 h-3.5 text-[#1D3557]" />}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-xs sm:text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238] transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Guardar y volver</span>
            </button>
          </div>
        </div>

        {isExam && (
          <nav
            aria-label="Secciones de la plantilla"
            className="sm:hidden border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-3 h-11"
          >
            <button
              type="button"
              onClick={() => setActiveTab('cover')}
              aria-current={activeTab === 'cover' ? 'page' : undefined}
              className={`h-full inline-flex items-center justify-center text-xs border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'cover'
                  ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                  : 'border-transparent text-[#52525B] dark:text-zinc-400'
              }`}
            >
              Carátula
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              aria-current={activeTab === 'questions' ? 'page' : undefined}
              className={`h-full inline-flex items-center justify-center text-xs border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'questions'
                  ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                  : 'border-transparent text-[#52525B] dark:text-zinc-400'
              }`}
            >
              Preguntas ({questionCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('design')}
              aria-current={activeTab === 'design' ? 'page' : undefined}
              className={`h-full inline-flex items-center justify-center text-xs border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'design'
                  ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                  : 'border-transparent text-[#52525B] dark:text-zinc-400'
              }`}
            >
              Diseño PDF
            </button>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Template metadata bar */}
        <section className="app-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2 mb-1.5">
              <label htmlFor="tpl-edit-name" className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                Nombre de la plantilla
              </label>
              <span className="text-[11px] font-medium text-[#1D3557] dark:text-zinc-400">
                · {isExam ? 'Examen completo' : 'Diseño de carátula'}
              </span>
            </div>
            <input
              id="tpl-edit-name"
              type="text"
              value={template.name}
              onChange={(e) => patchTemplate({ name: e.target.value })}
              placeholder={isExam ? 'Nombre del examen plantilla' : 'Nombre del diseño de carátula'}
              className="app-input w-full h-10 px-3 text-sm font-medium"
            />
          </div>
          <div className="md:col-span-7">
            <label htmlFor="tpl-edit-desc" className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5">
              Descripción breve (visible en la galería)
            </label>
            <input
              id="tpl-edit-desc"
              type="text"
              value={template.description}
              onChange={(e) => patchTemplate({ description: e.target.value })}
              placeholder="Ej. Formato formal para exámenes departamentales con logo centrado."
              className="app-input w-full h-10 px-3 text-sm"
            />
          </div>
        </section>

        {(!isExam || activeTab === 'cover') && (
          <CoverEditor
            cover={template.cover}
            questionCount={questionCount}
            totalPoints={totalPoints}
            paperSize={isExam ? template.exportSettings.paperSize : 'letter'}
            pdfDesign={isExam ? template.pdfDesign : undefined}
            onChange={(cover) => patchTemplate({ cover })}
          />
        )}

        {isExam && activeTab === 'questions' && (
          <QuestionEditor
            questions={template.questions}
            optionCount={template.exportSettings.optionCount}
            subjectMode={template.subjectMode}
            subjectName={template.subjectName}
            onChange={(questions) =>
              onUpdate({
                ...template,
                questions,
                updatedAt: new Date().toISOString(),
              })
            }
          />
        )}

        {isExam && activeTab === 'design' && (
          <PdfDesignEditor
            exam={
              {
                id: template.id,
                createdAt: template.createdAt,
                updatedAt: template.updatedAt,
                cover: template.cover,
                questions: template.questions,
                exportSettings: template.exportSettings,
                pdfDesign: template.pdfDesign,
              } satisfies Exam
            }
            onChangeDesign={(pdfDesign) =>
              onUpdate({
                ...template,
                pdfDesign,
                updatedAt: new Date().toISOString(),
              })
            }
            onUpdateExportSettings={(patch) =>
              onUpdate({
                ...template,
                exportSettings: { ...template.exportSettings, ...patch },
                updatedAt: new Date().toISOString(),
              })
            }
            onChangeAnswerSheetInstructions={(answerSheetInstructions) =>
              onUpdate({
                ...template,
                cover: { ...template.cover, answerSheetInstructions },
                updatedAt: new Date().toISOString(),
              })
            }
          />
        )}
      </main>
    </div>
  );
}
