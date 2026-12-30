import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_AI_PROVIDERS,
  fetchProviderModels,
  GEMINI_MODEL_OPTIONS,
  type AiProviderId,
  type AiProviderInfo,
  type CustomModelsMap,
  type GeminiModelOption,
  type UserApiKeyMap,
} from '../utils/geminiStory';

interface SettingsModalProps {
  isOpen: boolean;
  providers: readonly AiProviderInfo[];
  savedProvider: AiProviderId;
  savedModel: string;
  savedUserApiKeys: UserApiKeyMap;
  savedCustomModels: CustomModelsMap;
  onSave: (
    provider: AiProviderId,
    model: string,
    userApiKeys: UserApiKeyMap,
    customModels: CustomModelsMap,
  ) => void;
  onRefreshProviders?: () => void;
  onClose: () => void;
}

export function SettingsModal({
  isOpen,
  providers,
  savedProvider,
  savedModel,
  savedUserApiKeys,
  savedCustomModels,
  onSave,
  onRefreshProviders,
  onClose,
}: SettingsModalProps) {
  const [providerInput, setProviderInput] = useState<AiProviderId>(savedProvider);
  const [modelInput, setModelInput] = useState<string>(savedModel);
  const [keysInput, setKeysInput] = useState<UserApiKeyMap>(savedUserApiKeys);
  const [customModelsInput, setCustomModelsInput] = useState<CustomModelsMap>(savedCustomModels);
  const [showKey, setShowKey] = useState(false);

  const [isAddingModel, setIsAddingModel] = useState(false);
  const [newModelId, setNewModelId] = useState('');
  const [newModelLabel, setNewModelLabel] = useState('');
  const [addModelError, setAddModelError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [fetchedModelsByProvider, setFetchedModelsByProvider] = useState<
    Partial<Record<AiProviderId, GeminiModelOption[]>>
  >({});
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const effectiveProviders = providers.length > 0 ? providers : DEFAULT_AI_PROVIDERS;
  const activeProvider =
    effectiveProviders.find((p) => p.id === providerInput) ?? effectiveProviders[0];

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setProviderInput(savedProvider);
      setModelInput(savedModel);
      setKeysInput(savedUserApiKeys);
      setCustomModelsInput(savedCustomModels);
      setShowKey(false);
      setIsAddingModel(false);
      setNewModelId('');
      setNewModelLabel('');
      setAddModelError(null);
      setFeedback(null);
      setModelError(null);
      onRefreshProviders?.();
    }
    wasOpenRef.current = isOpen;
  }, [
    isOpen,
    onRefreshProviders,
    savedCustomModels,
    savedModel,
    savedProvider,
    savedUserApiKeys,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const userAddedForProvider = useMemo(
    () => customModelsInput[providerInput] ?? [],
    [customModelsInput, providerInput],
  );

  const modelOptions = useMemo<GeminiModelOption[]>(() => {
    const fetched = fetchedModelsByProvider[providerInput];
    const base =
      fetched && fetched.length > 0
        ? fetched
        : providerInput === 'gemini'
          ? [...GEMINI_MODEL_OPTIONS]
          : [...activeProvider.models];

    const merged: GeminiModelOption[] = [...base];
    const seen = new Set(merged.map((m) => m.id));
    for (const custom of userAddedForProvider) {
      if (!seen.has(custom.id)) {
        seen.add(custom.id);
        merged.push(custom);
      }
    }

    if (modelInput && !seen.has(modelInput)) {
      return [
        {
          id: modelInput,
          label:
            providerInput === 'groq' && modelInput === 'llama-3.3-70b-versatile'
              ? `${modelInput} (Sudah dihentikan — pilih GPT-OSS 120B)`
              : modelInput,
          description: 'Model tersimpan sebelumnya.',
        },
        ...merged,
      ];
    }
    return merged;
  }, [activeProvider.models, fetchedModelsByProvider, modelInput, providerInput, userAddedForProvider]);

  if (!isOpen) return null;

  const currentProviderKey = keysInput[providerInput] ?? '';
  const hasAnyKeyForActive = Boolean(currentProviderKey.trim()) || activeProvider.configured;
  const isCurrentModelCustom = userAddedForProvider.some((m) => m.id === modelInput);

  const handleProviderChange = (nextId: AiProviderId) => {
    setProviderInput(nextId);
    const nextCfg =
      effectiveProviders.find((p) => p.id === nextId) ?? effectiveProviders[0];
    setModelInput(nextCfg.defaultModel);
    setShowKey(false);
    setIsAddingModel(false);
    setNewModelId('');
    setNewModelLabel('');
    setAddModelError(null);
    setModelError(null);
    if (feedback) setFeedback(null);
  };

  const handleKeyChange = (value: string) => {
    setKeysInput((prev) => ({ ...prev, [providerInput]: value }));
    if (feedback) setFeedback(null);
  };

  const handleClearKey = () => {
    setKeysInput((prev) => {
      const next = { ...prev };
      delete next[providerInput];
      return next;
    });
    if (feedback) setFeedback(null);
  };

  const handleAddModel = () => {
    const cleanId = newModelId.trim().replace(/^models\//, '');
    if (!cleanId) {
      setAddModelError('Masukkan ID model terlebih dahulu.');
      return;
    }
    if (!/^[a-zA-Z0-9._/:+-]+$/.test(cleanId)) {
      setAddModelError('ID model hanya boleh berisi huruf, angka, dan simbol . _ / : + -');
      return;
    }
    const cleanLabel = newModelLabel.trim() || cleanId;
    const existing = customModelsInput[providerInput] ?? [];
    if (existing.some((m) => m.id === cleanId) || modelOptions.some((m) => m.id === cleanId)) {
      setModelInput(cleanId);
      setIsAddingModel(false);
      setNewModelId('');
      setNewModelLabel('');
      setAddModelError(null);
      return;
    }

    const nextEntry: GeminiModelOption = {
      id: cleanId,
      label: cleanLabel,
      description: 'Model kustom yang ditambahkan pengguna.',
      supportsVision: true,
    };
    const nextCustom: CustomModelsMap = {
      ...customModelsInput,
      [providerInput]: [...existing, nextEntry],
    };
    setCustomModelsInput(nextCustom);
    setModelInput(cleanId);
    setIsAddingModel(false);
    setNewModelId('');
    setNewModelLabel('');
    setAddModelError(null);
    setFeedback(`Model "${cleanLabel}" ditambahkan. Klik Simpan untuk menyimpan perubahan.`);
  };

  const handleRemoveCustomModel = (modelIdToRemove: string) => {
    const filtered = (customModelsInput[providerInput] ?? []).filter(
      (m) => m.id !== modelIdToRemove,
    );
    setCustomModelsInput((prev) => ({
      ...prev,
      [providerInput]: filtered,
    }));
    if (modelInput === modelIdToRemove) {
      setModelInput(activeProvider.defaultModel);
    }
    setFeedback('Model kustom dihapus. Klik Simpan untuk menyimpan.');
  };

  const handleLoadModels = async () => {
    setModelError(null);
    setFeedback(null);
    setIsLoadingModels(true);

    try {
      const result = await fetchProviderModels(providerInput, fetch, undefined, keysInput);
      if (result.ok) {
        setFetchedModelsByProvider((prev) => ({ ...prev, [providerInput]: result.models }));
        if (!result.models.some((m) => m.id === modelInput)) {
          setModelInput(result.models[0].id);
        }
        setFeedback(`Ditemukan ${result.models.length} model ${activeProvider.label} aktif.`);
      } else {
        setModelError(result.message);
      }
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(providerInput, modelInput, keysInput, customModelsInput);
    setModelError(null);
    setFeedback(`Pengaturan AI (${activeProvider.label}) berhasil disimpan.`);
  };

  const activeModelOption = modelOptions.find((o) => o.id === modelInput);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#181b20] border border-[#2c323b] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#262b31]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-4 h-4 text-[#ffd23f] shrink-0" aria-hidden="true" />
            <h2
              id="settings-title"
              className="text-base font-semibold text-[#f3f4f6] truncate"
            >
              Pengaturan Penyedia AI
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pengaturan"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#9aa3ad] hover:text-[#f3f4f6] hover:bg-[#232830] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="rounded-lg bg-[#12151a] border border-[#262b31] px-3.5 py-2.5 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[11px] text-[#b8c0c9] leading-relaxed">
              API key yang Anda isi disimpan <strong className="font-semibold text-[#e5e7eb]">hanya di browser Anda</strong> (tidak dikirim ke repositori). Di hosting statis seperti GitHub Pages, AI otomatis dipanggil langsung dari browser memakai API key ini.
            </p>
          </div>

          {/* Provider dropdown */}
          <div className="space-y-1.5">
            <label
              htmlFor="ai-provider-select"
              className="block text-xs font-semibold text-[#e5e7eb]"
            >
              Penyedia AI Utama
            </label>
            <select
              id="ai-provider-select"
              data-testid="settings-provider-select"
              value={providerInput}
              onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
              className="w-full min-h-[44px] rounded-lg bg-[#111317] border border-[#2c323b] pl-3.5 pr-9 py-2.5 text-sm text-[#f3f4f6] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 transition-colors"
            >
              {effectiveProviders.map((prov) => {
                const hasBrowserKey = Boolean(keysInput[prov.id]?.trim());
                const statusLabel = hasBrowserKey
                  ? 'API key browser aktif'
                  : prov.configured
                    ? 'Aktif di server'
                    : 'Belum diset';
                return (
                  <option key={prov.id} value={prov.id}>
                    {prov.label} — {statusLabel}
                  </option>
                );
              })}
            </select>
            <p className="text-[11px] text-[#8b949e] leading-relaxed">
              {hasAnyKeyForActive
                ? currentProviderKey.trim()
                  ? `Menggunakan API key ${activeProvider.label} dari browser Anda.`
                  : `Menggunakan secret ${activeProvider.envVarName} dari server.`
                : `Belum ada API key ${activeProvider.label}. Isi di bawah atau atur ${activeProvider.envVarName} di server.`}
            </p>
          </div>

          {/* User-entered API key input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="user-api-key-input"
                className="text-xs font-semibold text-[#e5e7eb]"
              >
                API Key {activeProvider.label} (opsional)
              </label>
              {currentProviderKey.trim() && (
                <button
                  type="button"
                  data-testid="settings-clear-key"
                  onClick={handleClearKey}
                  className="text-[11px] font-semibold text-[#fca5a5] hover:text-[#fecaca] cursor-pointer"
                >
                  Hapus key
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="user-api-key-input"
                data-testid="settings-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={currentProviderKey}
                onChange={(e) => handleKeyChange(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={`Tempel API key ${activeProvider.label} Anda sendiri...`}
                className="w-full min-h-[44px] rounded-lg bg-[#111317] border border-[#2c323b] pl-3.5 pr-11 py-2.5 text-sm font-mono text-[#f3f4f6] placeholder:font-sans placeholder:text-[#5c6470] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 transition-colors"
              />
              <button
                type="button"
                aria-label={showKey ? 'Sembunyikan API key' : 'Tampilkan API key'}
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md text-[#9aa3ad] hover:text-[#f3f4f6] cursor-pointer"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Model selector + Add custom model button */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="gemini-model-select"
                className="text-xs font-semibold text-[#e5e7eb]"
              >
                Model {activeProvider.label}
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  data-testid="settings-load-models"
                  onClick={() => void handleLoadModels()}
                  disabled={isLoadingModels}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#ffd23f] hover:text-[#ffe073] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isLoadingModels ? (
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  )}
                  {isLoadingModels ? 'Memuat...' : 'Muat model'}
                </button>
                <button
                  type="button"
                  data-testid="settings-toggle-add-model"
                  onClick={() => {
                    setIsAddingModel((prev) => !prev);
                    setAddModelError(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#ffd23f] hover:text-[#ffe073] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah model
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                id="gemini-model-select"
                data-testid="settings-model-select"
                value={modelInput}
                onChange={(e) => {
                  setModelInput(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                className="flex-1 min-w-0 min-h-[44px] rounded-lg bg-[#111317] border border-[#2c323b] pl-3.5 pr-9 py-2.5 text-sm text-[#f3f4f6] focus:outline-none focus:border-[#ffd23f] focus:ring-2 focus:ring-[#ffd23f]/30 transition-colors"
              >
                {modelOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              {isCurrentModelCustom && (
                <button
                  type="button"
                  data-testid="settings-remove-custom-model"
                  aria-label="Hapus model kustom ini"
                  onClick={() => handleRemoveCustomModel(modelInput)}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#1f2329] border border-[#2c323b] text-[#9aa3ad] hover:text-[#f87171] hover:border-[#7f2d32] transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {isAddingModel && (
              <div
                data-testid="settings-add-model-form"
                className="rounded-lg bg-[#12151a] border border-[#2c323b] p-3 space-y-2.5 mt-2"
              >
                <div className="space-y-1">
                  <label htmlFor="new-model-id" className="block text-[11px] font-semibold text-[#cbd5e1]">
                    ID Model
                  </label>
                  <input
                    id="new-model-id"
                    data-testid="settings-new-model-id"
                    type="text"
                    value={newModelId}
                    onChange={(e) => {
                      setNewModelId(e.target.value);
                      if (addModelError) setAddModelError(null);
                    }}
                    placeholder={
                      providerInput === 'openrouter'
                        ? 'contoh: anthropic/claude-3.5-sonnet'
                        : providerInput === 'groq'
                          ? 'contoh: llama-3.1-8b-instant'
                          : providerInput === 'openai'
                            ? 'contoh: gpt-4.1-mini'
                            : 'contoh: gemini-2.5-flash'
                    }
                    className="w-full min-h-[38px] rounded-md bg-[#0e1014] border border-[#2c323b] px-3 py-1.5 text-xs font-mono text-[#f3f4f6] placeholder:font-sans placeholder:text-[#5c6470] focus:outline-none focus:border-[#ffd23f]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="new-model-label" className="block text-[11px] font-semibold text-[#cbd5e1]">
                    Nama tampilan (opsional)
                  </label>
                  <input
                    id="new-model-label"
                    data-testid="settings-new-model-label"
                    type="text"
                    value={newModelLabel}
                    onChange={(e) => setNewModelLabel(e.target.value)}
                    placeholder="contoh: Model Cepat Kustom"
                    className="w-full min-h-[38px] rounded-md bg-[#0e1014] border border-[#2c323b] px-3 py-1.5 text-xs text-[#f3f4f6] placeholder:text-[#5c6470] focus:outline-none focus:border-[#ffd23f]"
                  />
                </div>
                {addModelError && (
                  <p className="text-[11px] text-[#fca5a5]" role="alert">
                    {addModelError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingModel(false);
                      setAddModelError(null);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-md text-[11px] font-semibold text-[#9aa3ad] hover:text-[#e5e7eb] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    data-testid="settings-confirm-add-model"
                    onClick={handleAddModel}
                    className="min-h-[34px] px-3.5 py-1 rounded-md bg-[#ffd23f] text-[#1c1408] text-[11px] font-semibold hover:bg-[#ffdc66] cursor-pointer"
                  >
                    Tambahkan
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-[#8b949e] leading-relaxed">
              {activeModelOption?.description ||
                'Pilih atau tambahkan model untuk penyedia AI yang sedang digunakan.'}
            </p>
            {modelError && (
              <p className="text-[11px] text-[#fca5a5] leading-relaxed" role="alert">
                {modelError}
              </p>
            )}
          </div>

          {feedback && (
            <div
              role="status"
              data-testid="settings-feedback"
              className="rounded-lg bg-[#14251b] border border-[#245938] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#bbf7d0]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0" aria-hidden="true" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#262b31]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#1f2329] border border-[#2c323b] text-xs font-semibold text-[#d1d5db] hover:bg-[#272c34] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Tutup
            </button>
            <button
              type="submit"
              data-testid="settings-save-btn"
              className="min-h-[42px] inline-flex items-center justify-center px-5 py-2 rounded-lg bg-[#ffd23f] text-[#1c1408] text-xs font-semibold hover:bg-[#ffdc66] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Simpan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
