import { useMemo, useState } from 'react';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import type { Exam, Template, TemplateKind, WorkspaceTab } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import { applyCoverTemplateToExam } from '../lib/templates';
import type { ThemeMode } from '../lib/theme';
import { CoverEditor } from './CoverEditor';
import { QuestionEditor } from './QuestionEditor';
import { PdfDesignEditor } from './PdfDesignEditor';
import { ExamPreview } from './ExamPreview';
import { ExportPanel } from './ExportPanel';
import { ReviewPanel } from './ReviewPanel';
import { SaveTemplateModal } from './SaveTemplateModal';
import { ErrorBoundary } from './ErrorBoundary';

interface ExamWorkspaceProps {
  exam: Exam;
  theme: ThemeMode;
  onToggleTheme: () => void;
  availableCoverTemplates?: Template[];
  onSaveTemplate?: (name: string, description: string, kind: TemplateKind) => void;
  onUpdate: (next: Exam) => void;
  onBackToGallery: () => void;
}

const TABS: Array<[WorkspaceTab, string]> = [
  ['cover', 'Carátula'],
  ['questions', 'Preguntas'],
  ['design', 'Diseño PDF'],
  ['preview', 'Vista previa'],
  ['export', 'Exportar'],
  ['review', 'Revisión'],
];

export function ExamWorkspace({
  exam,
  theme,
  onToggleTheme,
  availableCoverTemplates,
  onSaveTemplate,
  onUpdate,
  onBackToGallery,
}: ExamWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('cover');
  const [saveCoverOpen, setSaveCoverOpen] = useState(false);
  const [coverNotice, setCoverNotice] = useState('');

  const totalPoints = exam.questions.reduce((acc, q) => acc + (Number(q.points) || 0), 0);
  const previewCode = useMemo(
    () => generateExamVersions(exam, 1)[0]?.uniqueCode ?? 'A7K3M',
    [exam]
  );

  const patchExam = (patch: Partial<Exam>) => {
    onUpdate({
      ...exam,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="min-h-screen app-canvas flex flex-col">
      <header className="sticky top-0 z-20 app-header">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-6">
          <button
            type="button"
            onClick={onBackToGallery}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-sm text-[#52525B] dark:text-zinc-300 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 max-w-[220px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate font-medium">
              {exam.cover.title.trim() || 'Galería'}
            </span>
          </button>

          <nav aria-label="Secciones del examen" className="hidden sm:flex items-center gap-6 h-full">
            {TABS.map(([tabId, label]) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  aria-current={active ? 'page' : undefined}
                  className={`h-full inline-flex items-center text-sm border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                      : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onToggleTheme}
            data-theme-toggle="workspace"
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="app-panel px-2.5 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#18181B] dark:text-white hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-[#1D3557]" />}
            <span className="hidden md:inline">{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>
          </button>
        </div>

        <nav
          aria-label="Secciones del examen"
          className="sm:hidden border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1 px-2 h-11 overflow-x-auto"
        >
          {TABS.map(([tabId, label]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                aria-current={active ? 'page' : undefined}
                className={`h-full inline-flex items-center justify-center px-2.5 text-xs border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                    : 'border-transparent text-[#52525B] dark:text-zinc-400'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <ErrorBoundary
          resetKey={`${exam.id}:${activeTab}`}
          onBack={onBackToGallery}
          description="No se pudo mostrar esta pestaña del examen. Tus datos siguen guardados en este navegador."
        >
          {activeTab === 'cover' && (
            <div className="space-y-4">
              {coverNotice && (
                <p
                  role="status"
                  className="app-panel text-xs font-medium text-[#1D3557] dark:text-zinc-200 px-3.5 py-2.5"
                >
                  {coverNotice}
                </p>
              )}
              <CoverEditor
                cover={exam.cover}
                questionCount={exam.questions.length}
                totalPoints={totalPoints}
                previewCode={previewCode}
                paperSize={exam.exportSettings.paperSize}
                pdfDesign={exam.pdfDesign}
                availableCoverTemplates={availableCoverTemplates}
                onApplyCoverTemplate={
                  availableCoverTemplates
                    ? (template) => {
                        const next = applyCoverTemplateToExam(exam, template);
                        onUpdate(next);
                        setCoverNotice(`Carátula «${template.name}» aplicada. Tus preguntas se conservaron.`);
                        setTimeout(() => setCoverNotice(''), 3500);
                      }
                    : undefined
                }
                onSaveCoverTemplate={onSaveTemplate ? () => setSaveCoverOpen(true) : undefined}
                onChange={(cover) => patchExam({ cover })}
              />
            </div>
          )}

          {activeTab === 'questions' && (
            <QuestionEditor
              questions={exam.questions}
              optionCount={exam.exportSettings.optionCount}
              subjectMode={exam.subjectMode}
              subjectName={exam.subjectName}
              onChange={(questions) => patchExam({ questions })}
            />
          )}

          {activeTab === 'design' && (
            <PdfDesignEditor
              exam={exam}
              onChangeDesign={(pdfDesign) => patchExam({ pdfDesign })}
              onUpdateExportSettings={(patch) =>
                patchExam({
                  exportSettings: { ...exam.exportSettings, ...patch },
                })
              }
              onChangeAnswerSheetInstructions={(answerSheetInstructions) =>
                patchExam({
                  cover: { ...exam.cover, answerSheetInstructions },
                })
              }
            />
          )}

          {activeTab === 'preview' && (
            <ExamPreview
              exam={exam}
              onUpdateSeed={(seed) =>
                patchExam({
                  exportSettings: { ...exam.exportSettings, seed },
                })
              }
            />
          )}

          {activeTab === 'export' && (
            <ExportPanel
              exam={exam}
              onUpdateSettings={(patch) =>
                patchExam({
                  exportSettings: { ...exam.exportSettings, ...patch },
                })
              }
            />
          )}

          {activeTab === 'review' && <ReviewPanel exam={exam} />}
        </ErrorBoundary>
      </main>

      {onSaveTemplate && (
        <SaveTemplateModal
          open={saveCoverOpen}
          title="Guardar diseño de carátula"
          defaultName={exam.cover.title.trim() ? `Carátula ${exam.cover.title.trim()}` : 'Mi carátula'}
          defaultKind="cover"
          lockKind
          onCancel={() => setSaveCoverOpen(false)}
          onSave={(name, description) => {
            onSaveTemplate(name, description, 'cover');
            setSaveCoverOpen(false);
            setCoverNotice(`Carátula «${name}» guardada en la galería de plantillas.`);
            setTimeout(() => setCoverNotice(''), 3500);
          }}
        />
      )}
    </div>
  );
}
