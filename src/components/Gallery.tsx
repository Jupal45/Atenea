import { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Download,
  FileText,
  LayoutTemplate,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { AuthRecord, Exam, Template, TemplateKind } from '../types/exam';
import { createOrUpdatePassword, verifyPassword } from '../lib/crypto';
import {
  downloadProfileBackup,
  parseAndValidateBackup,
  type ProfileBackup,
} from '../lib/backup';
import { BUILT_IN_TEMPLATES } from '../lib/templates';
import { ConfirmModal } from './ConfirmModal';
import { SaveTemplateModal } from './SaveTemplateModal';
import { TemplateMiniCover } from './TemplateMiniCover';

export type GallerySection = 'exams' | 'templates';
type TemplateFilter = 'all' | TemplateKind;

interface GalleryProps {
  exams: Exam[];
  templates: Template[];
  activeSection: GallerySection;
  onChangeSection: (section: GallerySection) => void;
  authRecord: AuthRecord;
  onCreateExam: () => void;
  onOpenExam: (examId: string) => void;
  onDuplicateExam: (examId: string) => void;
  onDeleteExam: (examId: string) => void;
  onUseTemplate: (template: Template) => void;
  onCreateTemplate: (kind: TemplateKind) => void;
  onEditTemplate: (templateId: string) => void;
  onDuplicateTemplate: (template: Template) => void;
  onDeleteTemplate: (templateId: string) => void;
  onSaveExamAsTemplate: (exam: Exam, name: string, description: string, kind: TemplateKind) => void;
  onLock: () => void;
  onPasswordChanged: (record: AuthRecord) => void;
  onImportProfile: (backup: ProfileBackup) => void;
  onDeleteProfile: () => void;
}

function formatDateEs(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function Gallery({
  exams,
  templates,
  activeSection,
  onChangeSection,
  authRecord,
  onCreateExam,
  onOpenExam,
  onDuplicateExam,
  onDeleteExam,
  onUseTemplate,
  onCreateTemplate,
  onEditTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onSaveExamAsTemplate,
  onLock,
  onPasswordChanged,
  onImportProfile,
  onDeleteProfile,
}: GalleryProps) {
  const importFileRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<Exam | null>(null);
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<Template | null>(null);
  const [saveFromExamTarget, setSaveFromExamTarget] = useState<Exam | null>(null);
  const [newTemplateModalOpen, setNewTemplateModalOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState<TemplateFilter>('all');
  const [galleryNotice, setGalleryNotice] = useState('');

  const [deleteProfileOpen, setDeleteProfileOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    backup: ProfileBackup;
    fileName: string;
  } | null>(null);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [nextPwd, setNextPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSaved, setPwdSaved] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [backupError, setBackupError] = useState('');

  const showNotice = (msg: string) => {
    setGalleryNotice(msg);
    setTimeout(() => setGalleryNotice(''), 3500);
  };

  const filteredUserTemplates = useMemo(
    () =>
      templateFilter === 'all'
        ? templates
        : templates.filter((t) => t.kind === templateFilter),
    [templates, templateFilter]
  );

  const filteredBuiltInTemplates = useMemo(
    () =>
      templateFilter === 'all'
        ? BUILT_IN_TEMPLATES
        : BUILT_IN_TEMPLATES.filter((t) => t.kind === templateFilter),
    [templateFilter]
  );

  const handleDownloadBackup = () => {
    setBackupError('');
    setBackupNotice('');
    try {
      const file = downloadProfileBackup(authRecord, exams, templates);
      setBackupNotice(
        `Respaldo descargado: ${file} (${exams.length} ${
          exams.length === 1 ? 'examen' : 'exámenes'
        }, ${templates.length} ${templates.length === 1 ? 'plantilla' : 'plantillas'}).`
      );
    } catch {
      setBackupError('No se pudo generar el archivo de respaldo.');
    }
  };

  const handleImportFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    setBackupNotice('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setBackupError(result.error);
        return;
      }
      setPendingImport({ backup: result.backup, fileName: file.name });
    };
    reader.onerror = () => {
      setBackupError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file);
    if (importFileRef.current) importFileRef.current.value = '';
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    setPwdSaved(false);
    const valid = await verifyPassword(currentPwd, authRecord);
    if (!valid) {
      setPwdError('La contraseña actual es incorrecta.');
      return;
    }
    if (nextPwd.length < 4) {
      setPwdError('La nueva contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (nextPwd !== confirmPwd) {
      setPwdError('Las contraseñas nuevas no coinciden.');
      return;
    }
    const updated = await createOrUpdatePassword(nextPwd);
    onPasswordChanged(updated);
    setCurrentPwd('');
    setNextPwd('');
    setConfirmPwd('');
    setPwdSaved(true);
    setTimeout(() => {
      setPwdOpen(false);
      setPwdSaved(false);
    }, 800);
  };

  const renderTemplateCard = (template: Template) => {
    const isExam = template.kind === 'exam';
    const qCount = isExam ? template.questions.length : 0;

    return (
      <article
        key={template.id}
        className="bg-white border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors flex flex-col overflow-hidden"
      >
        <div className="bg-[#F4F4F5] border-b border-[#E4E4E7] p-5 flex items-center justify-center">
          <div className="w-full max-w-[164px] paper-sheet">
            <TemplateMiniCover cover={template.cover} />
          </div>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium text-[#71717A] tabular-nums">
              {isExam
                ? `Examen completo · ${qCount} ${qCount === 1 ? 'reactivo' : 'reactivos'}`
                : 'Solo carátula'}
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-[#18181B] leading-snug line-clamp-2">
              {template.name}
            </h3>
            {template.description.trim() && (
              <p className="mt-1.5 text-xs text-[#52525B] leading-relaxed line-clamp-2">
                {template.description}
              </p>
            )}
          </div>

          <div className="pt-3.5 border-t border-[#F0F0F2] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onUseTemplate(template)}
              className="text-xs font-semibold text-[#1D3557] hover:underline underline-offset-4 whitespace-nowrap"
            >
              {isExam ? 'Usar plantilla' : 'Usar carátula'}
            </button>

            <div className="flex items-center gap-0.5">
              {!template.builtIn && (
                <button
                  type="button"
                  onClick={() => onEditTemplate(template.id)}
                  aria-label={`Editar plantilla ${template.name}`}
                  title="Editar plantilla"
                  className="p-1.5 text-[#71717A] hover:text-[#18181B] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onDuplicateTemplate(template);
                  showNotice(
                    template.builtIn
                      ? `Copia de «${template.name}» añadida a Mis plantillas.`
                      : `Plantilla «${template.name}» duplicada.`
                  );
                }}
                aria-label={`Duplicar plantilla ${template.name}`}
                title="Duplicar en Mis plantillas"
                className="p-1.5 text-[#71717A] hover:text-[#18181B] transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {!template.builtIn && (
                <button
                  type="button"
                  onClick={() => setDeleteTemplateTarget(template)}
                  aria-label={`Eliminar plantilla ${template.name}`}
                  title="Eliminar plantilla"
                  className="p-1.5 text-[#71717A] hover:text-[#B91C1C] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  const totalTemplatesCount = templates.length + BUILT_IN_TEMPLATES.length;

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col">
      <header className="border-b border-[#E4E4E7] bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center whitespace-nowrap shrink-0">
            <span className="text-base font-semibold tracking-tight text-[#18181B]">
              Atenea
            </span>
          </div>

          <nav className="flex items-center gap-3.5 sm:gap-6 text-xs sm:text-sm text-[#52525B]">
            <button
              type="button"
              onClick={onCreateExam}
              aria-label="Nuevo examen"
              className="flex items-center gap-1.5 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nuevo examen</span>
              <span className="sm:hidden">Nuevo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBackupError('');
                setBackupNotice('');
                setPwdError('');
                setPwdOpen(true);
              }}
              className="flex items-center gap-1.5 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              <span>Perfil</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              className="flex items-center gap-1.5 hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear</span>
            </button>
          </nav>

          {activeSection === 'templates' && (
            <button
              type="button"
              onClick={() => setNewTemplateModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-[#1D3557] text-white text-sm font-medium hover:bg-[#142640] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva plantilla</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="border-b border-[#E4E4E7]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#18181B]">
                {activeSection === 'exams' ? 'Galería' : 'Galería de plantillas'}
              </h1>
              <p className="mt-1 text-sm text-[#52525B] tabular-nums">
                {activeSection === 'exams'
                  ? exams.length === 0
                    ? 'Sin exámenes guardados'
                    : `${exams.length} ${exams.length === 1 ? 'examen guardado' : 'exámenes guardados'}`
                  : `${templates.length} ${templates.length === 1 ? 'propia' : 'propias'} · ${BUILT_IN_TEMPLATES.length} prediseñadas`}
              </p>
            </div>
          </div>

          <div role="tablist" aria-label="Secciones de la galería" className="flex items-center gap-6">
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'exams'}
              onClick={() => onChangeSection('exams')}
              className={`pb-3 text-sm border-b-2 transition-colors whitespace-nowrap tabular-nums ${
                activeSection === 'exams'
                  ? 'border-[#1D3557] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Exámenes ({exams.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'templates'}
              onClick={() => onChangeSection('templates')}
              className={`pb-3 text-sm border-b-2 transition-colors whitespace-nowrap tabular-nums ${
                activeSection === 'templates'
                  ? 'border-[#1D3557] text-[#18181B] font-semibold'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              Plantillas ({totalTemplatesCount})
            </button>
          </div>
        </div>

        {galleryNotice && (
          <p
            role="status"
            className="mt-6 text-xs font-medium text-[#1D3557] bg-white border border-[#1D3557]/25 px-3.5 py-2.5"
          >
            {galleryNotice}
          </p>
        )}

        {activeSection === 'exams' ? (
          exams.length === 0 ? (
            <section className="py-20 sm:py-24 max-w-md mx-auto text-center">
              <h2 className="text-lg font-semibold text-[#18181B]">
                Tu galería está vacía
              </h2>
              <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                Crea tu primer examen desde cero o empieza desde un diseño o examen
                en la galería de plantillas.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onCreateExam}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#1D3557] text-white text-sm font-medium hover:bg-[#142640] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear primer examen</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSection('templates')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-[#D4D4D8] text-[#18181B] text-sm font-medium hover:border-[#1D3557] transition-colors whitespace-nowrap"
                >
                  <LayoutTemplate className="w-4 h-4" />
                  <span>Ver plantillas</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {exams.map((exam) => {
                const qCount = exam.questions.length;
                return (
                  <article
                    key={exam.id}
                    className="bg-white border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors flex flex-col justify-between p-6"
                  >
                    <div>
                      <div className="text-xs text-[#71717A] flex items-center gap-2 truncate">
                        <span>{exam.cover.institution.trim() || 'Sin institución'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{exam.exportSettings.seed}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenExam(exam.id)}
                        className="mt-3 text-left block w-full group"
                      >
                        <h2 className="text-lg font-semibold text-[#18181B] group-hover:text-[#1D3557] transition-colors line-clamp-2">
                          {exam.cover.title.trim() || 'Examen sin título'}
                        </h2>
                        {exam.cover.subtitle.trim() && (
                          <p className="mt-1 text-sm text-[#52525B] line-clamp-1">
                            {exam.cover.subtitle}
                          </p>
                        )}
                      </button>

                      <div className="mt-5 text-xs text-[#52525B] flex items-center gap-2 tabular-nums">
                        <span>
                          {qCount} {qCount === 1 ? 'reactivo' : 'reactivos'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {exam.exportSettings.versionCount}{' '}
                          {exam.exportSettings.versionCount === 1 ? 'versión' : 'versiones'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateEs(exam.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[#F0F0F2] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenExam(exam.id)}
                        className="text-sm font-medium text-[#1D3557] hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        Abrir editor
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSaveFromExamTarget(exam)}
                          aria-label={`Guardar ${exam.cover.title} como plantilla`}
                          title="Guardar como plantilla"
                          className="p-2 text-[#71717A] hover:text-[#1D3557] transition-colors"
                        >
                          <BookmarkPlus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateExam(exam.id)}
                          aria-label={`Duplicar ${exam.cover.title}`}
                          title="Duplicar examen"
                          className="p-2 text-[#71717A] hover:text-[#18181B] transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exam)}
                          aria-label={`Eliminar ${exam.cover.title}`}
                          title="Eliminar examen"
                          className="p-2 text-[#71717A] hover:text-[#B91C1C] transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <div className="mt-6 space-y-10">
            {/* Filter strip */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F4F4F5] border border-[#E4E4E7]">
                {(
                  [
                    ['all', 'Todas'],
                    ['exam', 'Exámenes'],
                    ['cover', 'Carátulas'],
                  ] as Array<[TemplateFilter, string]>
                ).map(([filterId, label]) => (
                  <button
                    key={filterId}
                    type="button"
                    onClick={() => setTemplateFilter(filterId)}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      templateFilter === filterId
                        ? 'bg-white text-[#18181B] border border-[#D4D4D8]'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setNewTemplateModalOpen(true)}
                className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 bg-[#1D3557] text-white text-xs font-medium hover:bg-[#142640] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva plantilla</span>
              </button>
            </div>

            {/* User-saved templates */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#18181B]">
                  Mis plantillas
                </h2>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {filteredUserTemplates.length}
                </span>
              </div>

              {filteredUserTemplates.length === 0 ? (
                <div className="bg-white border border-dashed border-[#D4D4D8] px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-[#52525B]">
                    {templates.length === 0
                      ? 'Aún no has guardado plantillas propias. Crea una nueva o guarda cualquier examen o carátula.'
                      : 'Ninguna de tus plantillas coincide con este filtro.'}
                  </p>
                  {templates.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setNewTemplateModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white border border-[#1D3557] text-xs font-medium text-[#1D3557] hover:bg-[#1D3557] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Crear plantilla</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredUserTemplates.map(renderTemplateCard)}
                </div>
              )}
            </section>

            {/* Built-in presets */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#18181B]">
                  Plantillas prediseñadas
                </h2>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {filteredBuiltInTemplates.length}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredBuiltInTemplates.map(renderTemplateCard)}
              </div>
            </section>
          </div>
        )}
      </main>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Eliminar examen"
        description={
          deleteTarget
            ? `Se eliminará «${deleteTarget.cover.title}» de tu galería de forma permanente.`
            : ''
        }
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteExam(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />

      <ConfirmModal
        open={deleteTemplateTarget !== null}
        title="Eliminar plantilla"
        description={
          deleteTemplateTarget
            ? `Se eliminará «${deleteTemplateTarget.name}» de Mis plantillas. Los exámenes creados con ella no se verán afectados.`
            : ''
        }
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setDeleteTemplateTarget(null)}
        onConfirm={() => {
          if (deleteTemplateTarget) onDeleteTemplate(deleteTemplateTarget.id);
          setDeleteTemplateTarget(null);
        }}
      />

      <SaveTemplateModal
        open={saveFromExamTarget !== null}
        defaultName={saveFromExamTarget?.cover.title.trim() || 'Plantilla de examen'}
        questionCount={saveFromExamTarget?.questions.length ?? 0}
        onCancel={() => setSaveFromExamTarget(null)}
        onSave={(name, description, kind) => {
          if (saveFromExamTarget) {
            onSaveExamAsTemplate(saveFromExamTarget, name, description, kind);
            showNotice(`Plantilla «${name}» guardada en la galería de plantillas.`);
          }
          setSaveFromExamTarget(null);
        }}
      />

      {/* New template kind chooser modal */}
      {newTemplateModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Nueva plantilla"
          className="fixed inset-0 z-50 bg-[#18181B]/35 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E4E4E7] w-full max-w-md p-6 paper-sheet space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#18181B]">Nueva plantilla</h2>
                <p className="mt-1 text-xs text-[#71717A]">
                  Elige qué tipo de plantilla deseas diseñar y guardar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewTemplateModalOpen(false)}
                aria-label="Cerrar"
                className="p-1 text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setNewTemplateModalOpen(false);
                  onCreateTemplate('cover');
                }}
                className="w-full text-left p-4 bg-white border border-[#E4E4E7] hover:border-[#1D3557] transition-colors flex items-start gap-3.5"
              >
                <LayoutTemplate className="w-5 h-5 text-[#1D3557] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#18181B]">Diseño de carátula</div>
                  <div className="mt-0.5 text-xs text-[#52525B] leading-relaxed">
                    Define tipografía, estilo, logotipos, instrucciones y campos para aplicar a cualquier examen.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNewTemplateModalOpen(false);
                  onCreateTemplate('exam');
                }}
                className="w-full text-left p-4 bg-white border border-[#E4E4E7] hover:border-[#1D3557] transition-colors flex items-start gap-3.5"
              >
                <FileText className="w-5 h-5 text-[#1D3557] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#18181B]">Examen completo</div>
                  <div className="mt-0.5 text-xs text-[#52525B] leading-relaxed">
                    Incluye una carátula personalizada y un conjunto de reactivos reutilizables.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteProfileOpen}
        title="Borrar perfil del creador"
        description="Se eliminarán tu contraseña, todos tus exámenes y tus plantillas guardadas en este navegador. Podrás crear un perfil nuevo de inmediato."
        confirmLabel="Borrar perfil"
        destructive
        onCancel={() => setDeleteProfileOpen(false)}
        onConfirm={() => {
          setDeleteProfileOpen(false);
          onDeleteProfile();
        }}
      />

      <ConfirmModal
        open={pendingImport !== null}
        title="Importar perfil"
        description={
          pendingImport
            ? `Se reemplazarán tu perfil, exámenes y plantillas actuales por «${pendingImport.fileName}» (${
                pendingImport.backup.exams.length
              } ${pendingImport.backup.exams.length === 1 ? 'examen' : 'exámenes'}, ${
                pendingImport.backup.templates.length
              } ${pendingImport.backup.templates.length === 1 ? 'plantilla' : 'plantillas'}).`
            : ''
        }
        confirmLabel="Reemplazar e importar"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) {
            onImportProfile(pendingImport.backup);
            const count = pendingImport.backup.exams.length;
            const tplCount = pendingImport.backup.templates.length;
            setBackupNotice(
              `Perfil importado (${count} ${count === 1 ? 'examen' : 'exámenes'}, ${tplCount} ${
                tplCount === 1 ? 'plantilla' : 'plantillas'
              }).`
            );
            setPwdOpen(true);
          }
          setPendingImport(null);
        }}
      />

      {pwdOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Perfil del creador"
          className="fixed inset-0 z-50 bg-[#18181B]/35 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-[#E4E4E7] w-full max-w-md p-6 paper-sheet my-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#18181B]">Perfil del creador</h2>
              <button
                type="button"
                onClick={() => {
                  setPwdOpen(false);
                  setPwdError('');
                }}
                aria-label="Cerrar"
                className="p-1 text-[#71717A] hover:text-[#18181B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1.5" htmlFor="cur-pwd">
                  Contraseña actual
                </label>
                <input
                  id="cur-pwd"
                  type="password"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1.5" htmlFor="new-pwd">
                  Nueva contraseña
                </label>
                <input
                  id="new-pwd"
                  type="password"
                  value={nextPwd}
                  onChange={(e) => setNextPwd(e.target.value)}
                  className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1.5" htmlFor="cnf-pwd">
                  Confirmar nueva contraseña
                </label>
                <input
                  id="cnf-pwd"
                  type="password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full h-10 bg-white border border-[#D4D4D8] px-3 text-sm"
                />
              </div>
              {pwdError && <p className="text-xs font-medium text-[#B91C1C]">{pwdError}</p>}
              {pwdSaved && <p className="text-xs font-medium text-[#1D3557]">Contraseña actualizada.</p>}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPwdOpen(false)}
                  className="px-4 py-2 text-sm text-[#52525B] border border-[#E4E4E7] hover:text-[#18181B]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-[#1D3557] text-white hover:bg-[#142640]"
                >
                  Guardar
                </button>
              </div>
            </form>

            {/* Profile backup download & import */}
            <div className="mt-6 pt-5 border-t border-[#E4E4E7] space-y-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181B]">
                  Respaldo del perfil
                </h3>
                <p className="mt-1 text-xs text-[#71717A] leading-relaxed">
                  Descarga tu contraseña, todos tus exámenes y tus plantillas guardadas en un
                  archivo para volver a importarlos cuando lo necesites.
                </p>
              </div>

              <input
                ref={importFileRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFilePick}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="h-9 px-3 bg-white border border-[#1D3557] text-xs font-medium text-[#1D3557] hover:bg-[#1D3557] hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="h-9 px-3 bg-white border border-[#D4D4D8] text-xs font-medium text-[#18181B] hover:border-[#18181B] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar perfil</span>
                </button>
              </div>

              {backupError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {backupError}
                </p>
              )}
              {backupNotice && !backupError && (
                <p role="status" className="text-xs font-medium text-[#1D3557]">
                  {backupNotice}
                </p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-[#E4E4E7] flex items-center justify-between gap-4">
              <div className="text-xs text-[#71717A]">
                ¿Quieres empezar de cero?
              </div>
              <button
                type="button"
                onClick={() => {
                  setPwdOpen(false);
                  setPwdError('');
                  setDeleteProfileOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] hover:text-[#B91C1C] transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Borrar perfil</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
