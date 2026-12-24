import { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Download,
  FileText,
  LayoutTemplate,
  Lock,
  Moon,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { AuthRecord, Exam, ExamSubjectMode, Template, TemplateKind } from '../types/exam';
import type { ThemeMode } from '../lib/theme';
import { createOrUpdatePassword, verifyPassword } from '../lib/crypto';
import {
  downloadProfileBackup,
  parseAndValidateBackup,
  type ProfileBackup,
} from '../lib/backup';
import { getExamSubjectLabel, normalizeSubjectMode } from '../lib/storage';
import { BUILT_IN_TEMPLATES } from '../lib/templates';
import { ConfirmModal } from './ConfirmModal';
import { NewExamModal } from './NewExamModal';
import { SaveTemplateModal } from './SaveTemplateModal';
import { TemplateMiniCover } from './TemplateMiniCover';

export type GallerySection = 'exams' | 'templates';
type TemplateFilter = 'all' | TemplateKind;
type SubjectFilter = 'all' | ExamSubjectMode;

interface GalleryProps {
  exams: Exam[];
  templates: Template[];
  activeSection: GallerySection;
  onChangeSection: (section: GallerySection) => void;
  authRecord: AuthRecord;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onCreateExam: (subjectMode: ExamSubjectMode, subjectName?: string) => void;
  onOpenExam: (examId: string) => void;
  onDuplicateExam: (examId: string) => void;
  onDeleteExam: (examId: string) => void;
  onUseTemplate: (template: Template) => void;
  onCreateTemplate: (
    kind: TemplateKind,
    subjectMode?: ExamSubjectMode,
    subjectName?: string
  ) => void;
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
  theme,
  onToggleTheme,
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
  const [newExamModalTarget, setNewExamModalTarget] = useState<null | 'exam' | 'template-exam'>(null);
  const [templateFilter, setTemplateFilter] = useState<TemplateFilter>('all');
  const [examSubjectFilter, setExamSubjectFilter] = useState<SubjectFilter>('all');
  const [templateSubjectFilter, setTemplateSubjectFilter] = useState<SubjectFilter>('all');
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

  const filteredExams = useMemo(
    () =>
      examSubjectFilter === 'all'
        ? exams
        : exams.filter((e) => normalizeSubjectMode(e.subjectMode) === examSubjectFilter),
    [exams, examSubjectFilter]
  );

  const matchesTemplateFilters = (t: Template) => {
    if (templateFilter !== 'all' && t.kind !== templateFilter) return false;
    if (templateFilter !== 'cover' && templateSubjectFilter !== 'all') {
      if (t.kind !== 'exam') return false;
      return normalizeSubjectMode(t.subjectMode) === templateSubjectFilter;
    }
    return true;
  };

  const filteredUserTemplates = useMemo(
    () => templates.filter(matchesTemplateFilters),
    [templates, templateFilter, templateSubjectFilter]
  );

  const filteredBuiltInTemplates = useMemo(
    () => BUILT_IN_TEMPLATES.filter(matchesTemplateFilters),
    [templateFilter, templateSubjectFilter]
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
        className="app-card overflow-hidden flex flex-col transition-colors hover:border-[#1D3557]/40 dark:hover:border-zinc-600"
      >
        <div className="bg-zinc-200/80 dark:bg-[#0D0D10] border-b border-zinc-200 dark:border-zinc-800 p-5 flex items-center justify-center">
          <div className="w-full max-w-[164px] paper-sheet pdf-sheet-isolated">
            <TemplateMiniCover cover={template.cover} />
          </div>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium text-[#52525B] dark:text-zinc-400 tabular-nums">
              {isExam
                ? `${getExamSubjectLabel(template)} · ${qCount} ${qCount === 1 ? 'reactivo' : 'reactivos'}`
                : 'Solo carátula'}
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-[#18181B] dark:text-white leading-snug line-clamp-2">
              {template.name}
            </h3>
            {template.description.trim() && (
              <p className="mt-1.5 text-xs text-[#52525B] dark:text-zinc-300 leading-relaxed line-clamp-2">
                {template.description}
              </p>
            )}
          </div>

          <div className="pt-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onUseTemplate(template)}
              className="text-xs font-semibold text-[#1D3557] dark:text-white hover:underline underline-offset-4 whitespace-nowrap"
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
                  className="p-1.5 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white transition-colors"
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
                className="p-1.5 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {!template.builtIn && (
                <button
                  type="button"
                  onClick={() => setDeleteTemplateTarget(template)}
                  aria-label={`Eliminar plantilla ${template.name}`}
                  title="Eliminar plantilla"
                  className="p-1.5 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 transition-colors"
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
    <div className="min-h-screen app-canvas flex flex-col text-[#18181B] dark:text-white">
      <header className="sticky top-0 z-30 app-header">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center whitespace-nowrap shrink-0">
            <span className="text-base font-semibold tracking-tight text-[#18181B] dark:text-white">
              Atenea
            </span>
          </div>

          <nav className="flex items-center gap-2 sm:gap-4 text-xs sm:text-sm text-[#52525B] dark:text-zinc-300">
            <button
              type="button"
              onClick={onToggleTheme}
              data-theme-toggle="home"
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg app-panel text-[#18181B] dark:text-white hover:bg-zinc-100 dark:hover:bg-[#222228] transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-zinc-200" />
                  <span className="hidden md:inline">Modo claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#1D3557]" />
                  <span className="hidden md:inline">Modo oscuro</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setNewExamModalTarget('exam')}
              aria-label="Nuevo examen"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" />
              <span>Perfil</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-[#18181B] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear</span>
            </button>

            {activeSection === 'templates' && (
              <button
                type="button"
                onClick={() => setNewTemplateModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva plantilla</span>
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-[#18181B] dark:text-white">
                {activeSection === 'exams' ? 'Galería' : 'Galería de plantillas'}
              </h1>
              <p className="mt-1 text-sm text-[#52525B] dark:text-zinc-300 tabular-nums">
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
                  ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                  : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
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
                  ? 'border-[#1D3557] dark:border-white text-[#18181B] dark:text-white font-semibold'
                  : 'border-transparent text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
              }`}
            >
              Plantillas ({totalTemplatesCount})
            </button>
          </div>
        </div>

        {galleryNotice && (
          <p
            role="status"
            className="mt-6 text-xs font-medium text-[#1D3557] dark:text-zinc-200 app-panel px-4 py-2.5"
          >
            {galleryNotice}
          </p>
        )}

        {activeSection === 'exams' ? (
          exams.length === 0 ? (
            <section className="my-12 py-16 px-6 max-w-lg mx-auto text-center app-card">
              <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">
                Tu galería está vacía
              </h2>
              <p className="mt-2 text-sm text-[#52525B] dark:text-zinc-300 leading-relaxed">
                Crea tu primer examen desde cero (matemáticas, lectura, ciencias o materias mixtas)
                o empieza desde un diseño en la galería de plantillas.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setNewExamModalTarget('exam')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-sm font-medium hover:bg-[#142640] dark:hover:bg-[#323238] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Crear primer examen</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSection('templates')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg app-panel text-[#18181B] dark:text-white text-sm font-medium hover:bg-zinc-100 dark:hover:bg-[#222228] transition-colors whitespace-nowrap"
                >
                  <LayoutTemplate className="w-4 h-4" />
                  <span>Ver plantillas</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="mt-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg app-panel">
                  {(
                    [
                      ['all', 'Todos'],
                      ['math', 'Solo Matemáticas'],
                      ['other', 'Otras materias'],
                      ['mixed', 'Mixtos'],
                    ] as Array<[SubjectFilter, string]>
                  ).map(([filterId, label]) => (
                    <button
                      key={filterId}
                      type="button"
                      onClick={() => setExamSubjectFilter(filterId)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        examSubjectFilter === filterId
                          ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                          : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                  {filteredExams.length} de {exams.length}
                </span>
              </div>

              {filteredExams.length === 0 ? (
                <div className="app-panel border-dashed px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-[#52525B] dark:text-zinc-300">
                    No tienes exámenes guardados bajo este enfoque.
                  </p>
                  <button
                    type="button"
                    onClick={() => setExamSubjectFilter('all')}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg app-card text-xs font-medium text-[#1D3557] dark:text-white hover:bg-[#1D3557] hover:text-white dark:hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
                  >
                    Mostrar todos
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredExams.map((exam) => {
                    const qCount = exam.questions.length;
                    return (
                      <article
                        key={exam.id}
                        className="app-card transition-colors hover:border-[#1D3557]/40 dark:hover:border-zinc-600 flex flex-col justify-between p-6"
                      >
                        <div>
                          <div className="text-xs text-[#52525B] dark:text-zinc-400 flex items-center gap-2 truncate">
                            <span className="font-medium text-[#1D3557] dark:text-zinc-200 shrink-0">
                              {getExamSubjectLabel(exam)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{exam.cover.institution.trim() || 'Sin institución'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums shrink-0">{exam.exportSettings.seed}</span>
                          </div>

                      <button
                        type="button"
                        onClick={() => onOpenExam(exam.id)}
                        className="mt-3 text-left block w-full group"
                      >
                        <h2 className="text-lg font-semibold text-[#18181B] dark:text-white group-hover:text-[#1D3557] dark:group-hover:text-zinc-200 transition-colors line-clamp-2">
                          {exam.cover.title.trim() || 'Examen sin título'}
                        </h2>
                        {exam.cover.subtitle.trim() && (
                          <p className="mt-1 text-sm text-[#52525B] dark:text-zinc-300 line-clamp-1">
                            {exam.cover.subtitle}
                          </p>
                        )}
                      </button>

                      <div className="mt-5 text-xs text-[#52525B] dark:text-zinc-400 flex items-center gap-2 tabular-nums">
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

                    <div className="mt-6 pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenExam(exam.id)}
                        className="text-sm font-medium text-[#1D3557] dark:text-white hover:underline underline-offset-4 whitespace-nowrap"
                      >
                        Abrir editor
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSaveFromExamTarget(exam)}
                          aria-label={`Guardar ${exam.cover.title} como plantilla`}
                          title="Guardar como plantilla"
                          className="p-2 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#1D3557] dark:hover:text-white transition-colors"
                        >
                          <BookmarkPlus className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateExam(exam.id)}
                          aria-label={`Duplicar ${exam.cover.title}`}
                          title="Duplicar examen"
                          className="p-2 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exam)}
                          aria-label={`Eliminar ${exam.cover.title}`}
                          title="Eliminar examen"
                          className="p-2 rounded-lg text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
                </div>
              )}
            </div>
          )
        ) : (
          <div className="mt-6 space-y-10">
            {/* Filter strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg app-panel">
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
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        templateFilter === filterId
                          ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                          : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {templateFilter !== 'cover' && (
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg app-panel">
                    {(
                      [
                        ['all', 'Todas las materias'],
                        ['math', 'Matemáticas'],
                        ['other', 'Otras materias'],
                        ['mixed', 'Mixto'],
                      ] as Array<[SubjectFilter, string]>
                    ).map(([subjId, label]) => (
                      <button
                        key={subjId}
                        type="button"
                        onClick={() => setTemplateSubjectFilter(subjId)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                          templateSubjectFilter === subjId
                            ? 'bg-white dark:bg-[#27272A] text-[#18181B] dark:text-white shadow-sm'
                            : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setNewTemplateModalOpen(true)}
                className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white text-xs font-medium hover:bg-[#142640] dark:hover:bg-[#323238] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva plantilla</span>
              </button>
            </div>

            {/* User-saved templates */}
            <section className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Mis plantillas
                </h2>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
                  {filteredUserTemplates.length}
                </span>
              </div>

              {filteredUserTemplates.length === 0 ? (
                <div className="app-panel border-dashed px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-sm text-[#52525B] dark:text-zinc-300">
                    {templates.length === 0
                      ? 'Aún no has guardado plantillas propias. Crea una nueva o guarda cualquier examen o carátula.'
                      : 'Ninguna de tus plantillas coincide con este filtro.'}
                  </p>
                  {templates.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setNewTemplateModalOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg app-card text-xs font-medium text-[#1D3557] dark:text-white hover:bg-[#1D3557] hover:text-white dark:hover:bg-[#27272A] transition-colors whitespace-nowrap shrink-0"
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
                <h2 className="text-sm font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Plantillas prediseñadas
                </h2>
                <span className="text-xs text-[#52525B] dark:text-zinc-400 tabular-nums">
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
          className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 flex items-center justify-center p-4"
        >
          <div className="app-modal w-full max-w-md p-6 space-y-5 text-[#18181B] dark:text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">Nueva plantilla</h2>
                <p className="mt-1 text-xs text-[#52525B] dark:text-zinc-400">
                  Elige qué tipo de plantilla deseas diseñar y guardar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewTemplateModalOpen(false)}
                aria-label="Cerrar"
                className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white"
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
                className="w-full text-left p-4 app-panel hover:border-[#1D3557]/50 dark:hover:border-zinc-500 transition-colors flex items-start gap-3.5"
              >
                <LayoutTemplate className="w-5 h-5 text-[#1D3557] dark:text-zinc-200 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                    Diseño de carátula
                  </div>
                  <div className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
                    Define tipografía, estilo, logotipos, instrucciones y campos para aplicar a cualquier examen.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setNewTemplateModalOpen(false);
                  setNewExamModalTarget('template-exam');
                }}
                className="w-full text-left p-4 app-panel hover:border-[#1D3557]/50 dark:hover:border-zinc-500 transition-colors flex items-start gap-3.5"
              >
                <FileText className="w-5 h-5 text-[#1D3557] dark:text-zinc-200 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                    Examen completo
                  </div>
                  <div className="mt-0.5 text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
                    Incluye una carátula personalizada y un conjunto de reactivos reutilizables.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <NewExamModal
        open={newExamModalTarget !== null}
        title={newExamModalTarget === 'template-exam' ? 'Nueva plantilla de examen' : 'Nuevo examen'}
        confirmLabel={newExamModalTarget === 'template-exam' ? 'Crear plantilla' : 'Crear examen'}
        onCancel={() => setNewExamModalTarget(null)}
        onConfirm={(subjectMode, subjectName) => {
          const target = newExamModalTarget;
          setNewExamModalTarget(null);
          if (target === 'template-exam') {
            onCreateTemplate('exam', subjectMode, subjectName);
          } else {
            onCreateExam(subjectMode, subjectName);
          }
        }}
      />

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
          className="fixed inset-0 z-50 bg-black/50 dark:bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="app-modal w-full max-w-md p-6 my-auto text-[#18181B] dark:text-white">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#18181B] dark:text-white">
                Perfil del creador
              </h2>
              <button
                type="button"
                onClick={() => {
                  setPwdOpen(false);
                  setPwdError('');
                }}
                aria-label="Cerrar"
                className="p-1 text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5" htmlFor="cur-pwd">
                  Contraseña actual
                </label>
                <input
                  id="cur-pwd"
                  type="password"
                  value={currentPwd}
                  onChange={(e) => setCurrentPwd(e.target.value)}
                  className="w-full h-10 app-input px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5" htmlFor="new-pwd">
                  Nueva contraseña
                </label>
                <input
                  id="new-pwd"
                  type="password"
                  value={nextPwd}
                  onChange={(e) => setNextPwd(e.target.value)}
                  className="w-full h-10 app-input px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] dark:text-zinc-300 mb-1.5" htmlFor="cnf-pwd">
                  Confirmar nueva contraseña
                </label>
                <input
                  id="cnf-pwd"
                  type="password"
                  value={confirmPwd}
                  onChange={(e) => setConfirmPwd(e.target.value)}
                  className="w-full h-10 app-input px-3 text-sm"
                />
              </div>
              {pwdError && <p className="text-xs font-medium text-[#B91C1C] dark:text-red-400">{pwdError}</p>}
              {pwdSaved && <p className="text-xs font-medium text-[#1D3557] dark:text-zinc-200">Contraseña actualizada.</p>}
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPwdOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm text-[#52525B] dark:text-zinc-300 app-panel hover:text-[#18181B] dark:hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-[#1D3557] dark:bg-[#27272A] dark:border dark:border-zinc-700 text-white hover:bg-[#142640] dark:hover:bg-[#323238]"
                >
                  Guardar
                </button>
              </div>
            </form>

            {/* Profile backup download & import */}
            <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#18181B] dark:text-white">
                  Respaldo del perfil
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-zinc-400 leading-relaxed">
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
                  className="h-9 px-3 rounded-lg app-panel text-xs font-medium text-[#1D3557] dark:text-white hover:bg-[#1D3557] hover:text-white dark:hover:bg-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar perfil</span>
                </button>
                <button
                  type="button"
                  onClick={() => importFileRef.current?.click()}
                  className="h-9 px-3 rounded-lg app-panel text-xs font-medium text-[#18181B] dark:text-white hover:border-[#1D3557] dark:hover:border-zinc-500 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar perfil</span>
                </button>
              </div>

              {backupError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C] dark:text-red-400">
                  {backupError}
                </p>
              )}
              {backupNotice && !backupError && (
                <p role="status" className="text-xs font-medium text-[#1D3557] dark:text-zinc-200">
                  {backupNotice}
                </p>
              )}
            </div>

            <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
              <div className="text-xs text-[#52525B] dark:text-zinc-400">
                ¿Quieres empezar de cero?
              </div>
              <button
                type="button"
                onClick={() => {
                  setPwdOpen(false);
                  setPwdError('');
                  setDeleteProfileOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] dark:text-zinc-400 hover:text-[#B91C1C] dark:hover:text-red-400 transition-colors whitespace-nowrap"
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
