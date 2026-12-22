import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Exam, Template, TemplateKind, WorkspaceTab } from '../types/exam';
import { generateExamVersions } from '../lib/mathEngine';
import { applyCoverTemplateToExam } from '../lib/templates';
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
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E7] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-6">
          <button
            type="button"
            onClick={onBackToGallery}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-sm text-[#52525B] hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0 max-w-[220px]"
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
                      ? 'border-[#1D3557] text-[#18181B] font-semibold'
                      : 'border-transparent text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="hidden sm:block w-[110px] shrink-0" aria-hidden="true" />
        </div>

        <nav
          aria-label="Secciones del examen"
          className="sm:hidden border-t border-[#F0F0F2] flex items-center gap-1 px-2 h-11 overflow-x-auto"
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
                    ? 'border-[#1D3557] text-[#18181B] font-semibold'
                    : 'border-transparent text-[#52525B]'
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
                  className="text-xs font-medium text-[#1D3557] bg-white border border-[#1D3557]/25 px-3.5 py-2.5"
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
