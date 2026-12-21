import { useRef, useState } from 'react';
import { Eye, EyeOff, Upload, UserPlus } from 'lucide-react';
import type { AuthRecord } from '../types/exam';
import { createOrUpdatePassword, verifyPassword } from '../lib/crypto';
import { parseAndValidateBackup, type ProfileBackup } from '../lib/backup';
import { APP_VERSION } from '../lib/appVersion';
import { ConfirmModal } from './ConfirmModal';

interface AuthGateProps {
  existingAuth: AuthRecord | null;
  existingExamCount: number;
  onAuthenticated: (record: AuthRecord) => void;
  onStartNewProfile: () => void;
  onImportProfile: (backup: ProfileBackup) => void;
}

export function AuthGate({
  existingAuth,
  existingExamCount,
  onAuthenticated,
  onStartNewProfile,
  onImportProfile,
}: AuthGateProps) {
  const isSetup = existingAuth === null;
  const fileRef = useRef<HTMLInputElement>(null);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [confirmNewProfile, setConfirmNewProfile] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    backup: ProfileBackup;
    fileName: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (isSetup) {
      if (password.length < 4) {
        setError('La contraseña debe tener al menos 4 caracteres.');
        return;
      }
      if (password !== confirm) {
        setError('Las contraseñas no coinciden.');
        return;
      }
      setSubmitting(true);
      try {
        const record = await createOrUpdatePassword(password);
        onAuthenticated(record);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError('Introduce tu contraseña para continuar.');
      return;
    }

    setSubmitting(true);
    try {
      const ok = await verifyPassword(password, existingAuth);
      if (!ok) {
        setError('Contraseña incorrecta.');
        setPassword('');
        return;
      }
      onAuthenticated(existingAuth);
    } finally {
      setSubmitting(false);
    }
  };

  const applyImport = (backup: ProfileBackup) => {
    onImportProfile(backup);
    setPassword('');
    setConfirm('');
    setError('');
    const count = backup.exams.length;
    setNotice(
      `Perfil importado (${count} ${count === 1 ? 'examen' : 'exámenes'}). Introduce tu contraseña para continuar.`
    );
  };

  const handlePickImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setNotice('');

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (existingAuth) {
        setPendingImport({ backup: result.backup, fileName: file.name });
      } else {
        applyImport(result.backup);
      }
    };
    reader.onerror = () => {
      setError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <main className="min-h-screen bg-[#FAFAFA] flex flex-col justify-between px-6 py-10">
      <div className="max-w-5xl w-full mx-auto flex items-center text-[#18181B]">
        <span className="text-base font-semibold tracking-tight">Atenea</span>
      </div>

      <section className="max-w-sm w-full mx-auto my-auto py-12">
        <h1 className="text-2xl font-semibold tracking-tight text-[#18181B] text-balance">
          {isSetup ? 'Define tu contraseña de acceso' : 'Desbloquea tu galería'}
        </h1>
        <p className="mt-2.5 text-sm text-[#52525B] leading-relaxed">
          {isSetup
            ? 'Protege tus exámenes y claves de respuesta antes de comenzar. Se guarda únicamente en este navegador.'
            : 'Introduce la contraseña del creador para abrir y editar tus exámenes guardados.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
          <div>
            <label
              htmlFor="apeironite-password"
              className="block text-xs font-medium text-[#52525B] mb-2"
            >
              Contraseña
            </label>
            <div className="relative">
              <input
                id="apeironite-password"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                autoFocus
                placeholder={isSetup ? 'Mínimo 4 caracteres' : 'Tu contraseña'}
                className="w-full h-11 bg-white border border-[#D4D4D8] px-3.5 pr-10 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D3557] focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-0 top-0 h-11 w-10 flex items-center justify-center text-[#71717A] hover:text-[#18181B] transition-colors"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="apeironite-password-confirm"
                className="block text-xs font-medium text-[#52525B] mb-2"
              >
                Confirmar contraseña
              </label>
              <input
                id="apeironite-password-confirm"
                type={showPwd ? 'text' : 'password'}
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  if (error) setError('');
                }}
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                className="w-full h-11 bg-white border border-[#D4D4D8] px-3.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#1D3557] focus:outline-none transition-colors"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          {notice && !error && (
            <p role="status" className="text-xs font-medium text-[#1D3557]">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 bg-[#1D3557] text-white text-sm font-medium hover:bg-[#142640] disabled:opacity-60 transition-colors"
          >
            {isSetup ? 'Fijar contraseña y entrar' : 'Desbloquear'}
          </button>
        </form>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={handlePickImportFile}
          className="hidden"
        />

        <div className="mt-8 pt-5 border-t border-[#E4E4E7] flex flex-col gap-2.5">
          {!isSetup && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setNotice('');
                setConfirmNewProfile(true);
              }}
              className="w-full h-10 bg-white border border-[#E4E4E7] hover:border-[#18181B] text-xs font-medium text-[#52525B] hover:text-[#18181B] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Iniciar un perfil nuevo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full h-10 bg-white border border-[#E4E4E7] hover:border-[#1D3557] text-xs font-medium text-[#52525B] hover:text-[#1D3557] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {isSetup ? 'Importar perfil guardado (.json)' : 'Importar perfil (.json)'}
            </span>
          </button>
        </div>
      </section>

      <footer className="max-w-5xl w-full mx-auto flex items-center justify-between text-xs text-[#71717A]">
        <div className="flex items-center gap-2.5">
          <span>Atenea</span>
          <span
            data-app-version={APP_VERSION}
            className="font-mono tabular-nums text-[11px] text-[#A1A1AA]"
          >
            v{APP_VERSION}
          </span>
        </div>
        <span>Almacenamiento local privado</span>
      </footer>

      <ConfirmModal
        open={confirmNewProfile}
        title="Iniciar un perfil nuevo"
        description={
          existingExamCount > 0
            ? existingExamCount === 1
              ? 'Se borrarán el perfil actual y su examen guardado en este navegador. Si quieres conservarlo, desbloquea primero para descargar tu perfil.'
              : `Se borrarán el perfil actual y sus ${existingExamCount} exámenes guardados en este navegador. Si quieres conservarlos, desbloquea primero para descargar tu perfil.`
            : 'Se reemplazará el perfil actual guardado en este navegador para que puedas definir una contraseña nueva.'
        }
        confirmLabel="Iniciar perfil nuevo"
        destructive
        onCancel={() => setConfirmNewProfile(false)}
        onConfirm={() => {
          setConfirmNewProfile(false);
          setPassword('');
          setConfirm('');
          setError('');
          setNotice('');
          onStartNewProfile();
        }}
      />

      <ConfirmModal
        open={pendingImport !== null}
        title="Reemplazar perfil actual"
        description={
          pendingImport
            ? `Se reemplazará el perfil actual por «${pendingImport.fileName}» (${
                pendingImport.backup.exams.length
              } ${pendingImport.backup.exams.length === 1 ? 'examen' : 'exámenes'}).`
            : ''
        }
        confirmLabel="Importar perfil"
        onCancel={() => setPendingImport(null)}
        onConfirm={() => {
          if (pendingImport) applyImport(pendingImport.backup);
          setPendingImport(null);
        }}
      />
    </main>
  );
}
