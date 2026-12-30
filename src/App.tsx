import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Boxes,
  Eye,
  FileText,
  Film,
  FolderKanban,
  Mic,
  Monitor,
  RefreshCw,
  Settings,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { CONTOH_CERITA } from './data/sampleStory';
import { CONTOH_KARTUN_2D } from './data/sampleKartun2dStory';
import type { BuiltinEngineId, Kartun2DStory } from './types/kartun2d';
import {
  computeKartun2DTimeline,
  getSafeKartun2DPreviewFrame,
  parseAndValidateKartun2DStory,
} from './utils/kartun2dValidator';
import {
  captureKartun2DShotFrames,
  renderKartun2DFrame,
} from './utils/kartun2dEngine';
import { runKartun2DPipeline } from './utils/kartun2dPipeline';
import { buildJsonTemplateForEngine } from './utils/jsonTemplate';
import {
  computeStoryTimeline,
  evaluateCapabilities,
  getSafeShotPreviewFrame,
  getShotIndexAtFrame,
} from './utils/engineHelpers';
import {
  detectBrowserCapabilities,
  loadEngineScript,
  loadMontserrat800,
} from './utils/engineLoader';
import {
  didResolutionChange,
  parseAndValidateStory,
  type StoryValidationError,
} from './utils/storyValidator';
import {
  computeMinPreviewIntervalMs,
  computePlaybackFrame,
  computePreviewDimensions,
  type PreviewFpsCap,
  type PreviewQuality,
  type RenderProgress,
} from './utils/renderMath';
import {
  checkH264Support,
  renderStoryToMp4,
  type RenderMp4Result,
} from './utils/mp4Renderer';
import {
  buildArrangedAudioBuffer,
  buildMixedAudioBuffer,
  decodeAudioFile,
  encodeAudioBufferToWavBlob,
  type NarratorAudioAsset,
  type SfxAudioClip,
} from './utils/audioProcessor';
import { clampSfxStartSeconds, clampVolume } from './utils/audioHelpers';
import type { StorySegmentMatch } from './utils/audioSplitter';
import {
  EnginePreview,
  PreviewQualityControls,
  SceneJumpControls,
} from './components/EnginePreview';
import { StoryEditor } from './components/StoryEditor';
import { RenderPanel, type RenderState } from './components/RenderPanel';
import { AudioPanel } from './components/AudioPanel';
import { StageControls } from './components/StageControls';
import { CompatibilityNotice } from './components/CompatibilityNotice';
import { ScriptGeneratorPanel } from './components/ScriptGeneratorPanel';
import { SettingsModal } from './components/SettingsModal';
import { SkillManagerPanel } from './components/SkillManagerPanel';
import { AutoModePanel } from './components/AutoModePanel';
import { VoScriptPanel } from './components/VoScriptPanel';
import { ModeSelectorScreen } from './components/ModeSelectorScreen';
import { DevNoticeModal } from './components/DevNoticeModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ProjectManagerPanel } from './components/ProjectManagerPanel';
import { VisualCheckPanel } from './components/VisualCheckPanel';
import { HomePage } from './components/HomePage';
import { TimelineEditorPage } from './components/TimelineEditorPage';
import {
  computeVisualCheckTimes,
  type EnginePackageV1,
} from './utils/enginePackage';
import {
  ENGINE_PACKAGE_SANDBOX_SRCDOC,
  EnginePackageSandboxClient,
} from './utils/enginePackageSandbox';
import {
  deleteStoredEnginePackage,
  listStoredEnginePackages,
  saveStoredEnginePackage,
} from './utils/enginePackageStorage';
import {
  checkEnginePackageExportSupport,
  exportEnginePackageToMp4,
  exportEnginePackageToWebm,
  type EngineExportSupport,
} from './utils/enginePackageExporter';
import {
  DEFAULT_AI_PROVIDERS,
  fetchAiProviders,
  loadCustomModels,
  loadSavedModel,
  loadSavedProvider,
  loadUserApiKeys,
  MAX_REPAIR_ATTEMPTS,
  MAX_REVIEW_ROUNDS,
  runFullStoryPipeline,
  runSkillStoryPipeline,
  saveCustomModels,
  saveModel,
  saveProvider,
  saveUserApiKeys,
  type AiProviderId,
  type AiProviderInfo,
  type CustomModelsMap,
  type GenerateStoryProgress,
  type UserApiKeyMap,
  type VisualReviewChange,
} from './utils/geminiStory';
import {
  exportSkillToZipBlob,
  parseSkillZipBuffer,
  validateBasicSkillStory,
  type SkillPackage,
} from './utils/skillPackage';
import {
  deleteStoredSkill,
  listStoredSkills,
  saveStoredSkill,
} from './utils/skillStorage';
import {
  buildSkillSandboxSrcDoc,
  SkillSandboxClient,
} from './utils/skillSandbox';
import { captureSkillShotFramesInSandbox } from './utils/skillSandboxCapture';
import {
  createInitialAutoSteps,
  MAX_AUTO_REVIEW_ROUNDS,
  runAutoModePipeline,
  runAutoRevision,
  type AutoReviewChange,
  type AutoStepState,
  type AutoStudyResult,
} from './utils/autoMode';
import {
  generateVoScript,
  type VoDeliveryMode,
  type VoSegment,
  type VoStylePreset,
} from './utils/voScript';
import {
  addPartToProject,
  base64ToBytes,
  bytesToBase64,
  createNewProject,
  deletePartFromProject,
  deleteStoredProject,
  duplicateProject,
  getActivePart,
  listStoredProjects,
  loadSavedActiveProjectId,
  loadSavedUiMode,
  parseProjectBackupJson,
  renameProject,
  sanitizeFileSlug,
  saveActiveProjectId,
  saveStoredProject,
  saveUiMode,
  serializeProjectBackup,
  updatePartInProject,
  type MobileNavTab,
  type StudioProject,
  type StudioUiMode,
} from './utils/projectStorage';
import { captureShotMiddleFrames } from './utils/frameCapture';
import { mergeAutoSyncIntoTemplate, type AutoSyncData } from './utils/songSync';
import type { CapabilityReport, EngineWindow, FontLoadStatus, Story } from './types/story';

type EngineStatus = 'idle' | 'loading' | 'ready' | 'error';

export default function App() {
  const [hasStory, setHasStory] = useState<boolean>(false);
  const hasStoryRef = useRef<boolean>(false);
  const [activeStory, setActiveStory] = useState<Story>(CONTOH_CERITA);
  const [editorText, setEditorText] = useState<string>('');
  const [appliedText, setAppliedText] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<StoryValidationError | null>(null);
  const [applyNotice, setApplyNotice] = useState<string | null>(null);

  // Built-in engine selector ('webgl2' 3D vs 'kartun2d' Flat 2D Storybook)
  const [builtinEngineId, setBuiltinEngineId] = useState<BuiltinEngineId>('webgl2');
  const [kartun2dStory, setKartun2dStory] = useState<Kartun2DStory>(CONTOH_KARTUN_2D);
  const kartun2dStoryRef = useRef<Kartun2DStory>(CONTOH_KARTUN_2D);

  // New-format v1 ES-module engine packages (manifest.json with mesin + api)
  const [enginePackages, setEnginePackages] = useState<EnginePackageV1[]>([]);
  const [selectedEnginePackageId, setSelectedEnginePackageId] = useState<string | null>(null);
  const [enginePkgStatus, setEnginePkgStatus] = useState<EngineStatus>('idle');
  const [enginePkgDuration, setEnginePkgDuration] = useState<number>(3);
  const [enginePkgStory, setEnginePkgStory] = useState<unknown>(null);
  const [enginePkgExportSupport, setEnginePkgExportSupport] = useState<EngineExportSupport | null>(null);

  const activeEnginePkg = useMemo(() => {
    if (!selectedEnginePackageId) return null;
    return enginePackages.find((p) => p.id === selectedEnginePackageId) ?? null;
  }, [enginePackages, selectedEnginePackageId]);

  const baseTimeline = useMemo(() => computeStoryTimeline(activeStory), [activeStory]);
  const kartun2dTimeline = useMemo(() => computeKartun2DTimeline(kartun2dStory), [kartun2dStory]);
  const enginePkgScenes = useMemo(() => {
    if (!activeEnginePkg) return [];
    const totalSeconds = Math.max(0.1, enginePkgDuration);
    return computeVisualCheckTimes(enginePkgStory, totalSeconds, 3);
  }, [activeEnginePkg, enginePkgDuration, enginePkgStory]);

  const initialFrame = 0;

  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>('full');
  const [previewFpsCap, setPreviewFpsCap] = useState<PreviewFpsCap>('native');

  const [engineStatus, setEngineStatus] = useState<EngineStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fontStatus, setFontStatus] = useState<FontLoadStatus>('loading');
  const [capabilities, setCapabilities] = useState<CapabilityReport | null>(null);
  const [currentFrame, setCurrentFrame] = useState<number>(initialFrame);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Stage 3: MP4 (and v1 WebM fallback) render state
  const [h264Supported, setH264Supported] = useState<boolean>(true);
  const [h264Reason, setH264Reason] = useState<string | null>(null);
  const [renderState, setRenderState] = useState<RenderState>('idle');
  const [renderProgress, setRenderProgress] = useState<RenderProgress | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderResult, setRenderResult] = useState<
    (RenderMp4Result & { format?: 'mp4' | 'webm' }) | null
  >(null);

  // Stage 4: narrator audio state (+ arranged timeline from auto-splitter) and separate SFX clips
  const [audioAsset, setAudioAsset] = useState<NarratorAudioAsset | null>(null);
  const [arrangedBuffer, setArrangedBuffer] = useState<AudioBuffer | null>(null);
  const [arrangedUrl, setArrangedUrl] = useState<string | null>(null);
  const [arrangeNotice, setArrangeNotice] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isDecodingAudio, setIsDecodingAudio] = useState<boolean>(false);
  const [narratorOffsetSeconds, setNarratorOffsetSeconds] = useState<number>(0);
  const [narratorVolume, setNarratorVolume] = useState<number>(1);
  const [narratorMuted, setNarratorMuted] = useState<boolean>(false);
  const [sfxClips, setSfxClips] = useState<SfxAudioClip[]>([]);
  const [sfxError, setSfxError] = useState<string | null>(null);
  const [isDecodingSfx, setIsDecodingSfx] = useState<boolean>(false);

  // Script -> multi-AI pipeline (server-side proxy with optional BYOK) & Settings state
  const [scriptText, setScriptText] = useState<string>('');
  const [providers, setProviders] = useState<readonly AiProviderInfo[]>(DEFAULT_AI_PROVIDERS);
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(() => loadSavedProvider());
  const [selectedModel, setSelectedModel] = useState<string>(() => loadSavedModel());
  const [userApiKeys, setUserApiKeys] = useState<UserApiKeyMap>(() => loadUserApiKeys());
  const [customModels, setCustomModels] = useState<CustomModelsMap>(() => loadCustomModels());
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [showDevNotice, setShowDevNotice] = useState<boolean>(true);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generateProgress, setGenerateProgress] = useState<GenerateStoryProgress | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateErrorShowSettings, setGenerateErrorShowSettings] = useState<boolean>(false);
  const [generateSuccess, setGenerateSuccess] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);
  const [preVisualReviewJson, setPreVisualReviewJson] = useState<string | null>(null);
  const [visualReviewRounds, setVisualReviewRounds] = useState<number>(0);
  const [visualReviewSummary, setVisualReviewSummary] = useState<string | null>(null);
  const [visualReviewChanges, setVisualReviewChanges] = useState<VisualReviewChange[]>([]);
  const [visualReviewSkippedReason, setVisualReviewSkippedReason] = useState<string | null>(null);

  // Uploaded custom skills (IndexedDB + sandboxed iframe)
  const [skills, setSkills] = useState<SkillPackage[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [skillStatus, setSkillStatus] = useState<EngineStatus>('idle');
  const [skillRuntimeError, setSkillRuntimeError] = useState<string | null>(null);

  // Mode Otomatis state (5-stage script -> skill -> JSON -> sandbox QA -> revise/save/MP4)
  const [workspaceMode, setWorkspaceMode] = useState<'auto' | 'manual'>('auto');
  const [autoScriptText, setAutoScriptText] = useState<string>('');
  const [autoReuseSkillId, setAutoReuseSkillId] = useState<string>('');
  const [autoSkill, setAutoSkill] = useState<SkillPackage | null>(null);
  const [autoSkillRev, setAutoSkillRev] = useState<number>(0);
  const [autoStoryJson, setAutoStoryJson] = useState<string | null>(null);
  const [autoStudy, setAutoStudy] = useState<AutoStudyResult | null>(null);
  const [autoStudyJson, setAutoStudyJson] = useState<string>('');
  const [autoSteps, setAutoSteps] = useState<AutoStepState[]>(() => createInitialAutoSteps(false));
  const [autoStatusMessage, setAutoStatusMessage] = useState<string | null>(null);
  const [autoRunning, setAutoRunning] = useState<boolean>(false);
  const [autoRevising, setAutoRevising] = useState<boolean>(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [autoErrorShowSettings, setAutoErrorShowSettings] = useState<boolean>(false);
  const [autoSuccess, setAutoSuccess] = useState<string | null>(null);
  const [autoFallbackNote, setAutoFallbackNote] = useState<string | null>(null);
  const [autoReviewRounds, setAutoReviewRounds] = useState<number>(0);
  const [autoReviewSummary, setAutoReviewSummary] = useState<string | null>(null);
  const [autoReviewChanges, setAutoReviewChanges] = useState<AutoReviewChange[]>([]);
  const [autoReviewSkippedReason, setAutoReviewSkippedReason] = useState<string | null>(null);
  const [autoRevisionText, setAutoRevisionText] = useState<string>('');
  const [autoRevisionSummary, setAutoRevisionSummary] = useState<string | null>(null);
  const [autoPreRevisionSnapshot, setAutoPreRevisionSnapshot] = useState<{
    storyJson: string;
    skill: SkillPackage;
  } | null>(null);

  // ElevenLabs v4 VO script state (auto-populated from main script by AI)
  const [voScriptText, setVoScriptText] = useState<string>('');
  const [voVoiceSuggestion, setVoVoiceSuggestion] = useState<string | null>(null);
  const [voSegments, setVoSegments] = useState<VoSegment[]>([]);
  const [voStyle, setVoStyle] = useState<VoStylePreset>('auto');
  const [voMode, setVoMode] = useState<VoDeliveryMode>('narasi');
  const [voIsGenerating, setVoIsGenerating] = useState<boolean>(false);
  const [voError, setVoError] = useState<string | null>(null);
  const [voErrorShowSettings, setVoErrorShowSettings] = useState<boolean>(false);
  const [voSuccess, setVoSuccess] = useState<string | null>(null);
  const [voFallbackNote, setVoFallbackNote] = useState<string | null>(null);

  // Fitur 1: UI Mode selector (localStorage), page switcher (Home / Studio / Timeline) & Studio tabs
  const [uiMode, setUiMode] = useState<StudioUiMode | null>(() => loadSavedUiMode());
  const [activePage, setActivePage] = useState<'home' | 'studio' | 'timeline'>('home');
  const [studioTab, setStudioTab] = useState<
    'generator' | 'naskah' | 'visual' | 'mesin' | 'vo' | 'audio' | 'render' | 'adegan' | 'proyek'
  >('generator');
  const [mobileTab, setMobileTab] = useState<MobileNavTab>('pratinjau');

  // Fitur 2: Projects (IndexedDB + autosave + single-file backup)
  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectsLoaded, setProjectsLoaded] = useState<boolean>(false);
  const [projectSaveStatus, setProjectSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [projectNotice, setProjectNotice] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const skipNextAutosaveRef = useRef<boolean>(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const engineRef = useRef<EngineWindow | null>(null);
  const skillCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skillIframeRef = useRef<HTMLIFrameElement | null>(null);
  const skillClientRef = useRef<SkillSandboxClient | null>(null);
  const skillStoryOverrideRef = useRef<string | null>(null);
  const skillRenderSeqRef = useRef<number>(0);
  const skillInFlightRef = useRef<boolean>(false);
  const enginePkgIframeRef = useRef<HTMLIFrameElement | null>(null);
  const enginePkgClientRef = useRef<EnginePackageSandboxClient | null>(null);
  const enginePkgSeqRef = useRef<number>(0);
  const enginePkgInFlightRef = useRef<boolean>(false);
  const activeStoryRef = useRef<Story>(CONTOH_CERITA);
  const activePageRef = useRef<'home' | 'studio' | 'timeline'>('home');
  const activeIsSkillRef = useRef<boolean>(false);
  const frameListenersRef = useRef<Set<(frame: number) => void>>(new Set());
  const previewQualityRef = useRef<PreviewQuality>('full');
  const lastInitSizeRef = useRef<[number, number]>(CONTOH_CERITA.ukuran ?? [720, 1280]);
  const frameRef = useRef<number>(initialFrame);
  const rafRef = useRef<number | null>(null);
  const scrubRafRef = useRef<number | null>(null);
  const pendingScrubFrameRef = useRef<number | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const generateAbortRef = useRef<AbortController | null>(null);
  const autoAbortRef = useRef<AbortController | null>(null);
  const voAbortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const arrangedUrlRef = useRef<string | null>(null);
  const effectiveAudioBufferRef = useRef<AudioBuffer | null>(null);
  const effectiveAudioDurationRef = useRef<number>(0);
  const narratorOffsetRef = useRef<number>(0);
  const narratorVolumeRef = useRef<number>(1);
  const narratorMutedRef = useRef<boolean>(false);
  const sfxClipsRef = useRef<SfxAudioClip[]>([]);
  const sfxAudioRefs = useRef<Record<string, HTMLAudioElement | null>>({});

  const isRendering = renderState === 'rendering';
  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [activeProjectId, projects],
  );
  const activePart = useMemo(
    () => (activeProject ? getActivePart(activeProject) : null),
    [activeProject],
  );
  const selectedSkillObj = useMemo(() => {
    if (!selectedSkillId) return null;
    if (autoSkill && autoSkill.id === selectedSkillId) return autoSkill;
    return skills.find((s) => s.id === selectedSkillId) ?? null;
  }, [selectedSkillId, skills, autoSkill]);
  const activeSkill = useMemo(() => {
    if (!selectedSkillObj || selectedSkillObj.kind === 'prompt') return null;
    return selectedSkillObj;
  }, [selectedSkillObj]);
  const activePromptSkill = useMemo(() => {
    if (!selectedSkillObj || selectedSkillObj.kind !== 'prompt') return null;
    return selectedSkillObj;
  }, [selectedSkillObj]);
  const isKartun2DActive = useMemo(
    () => !activeEnginePkg && !activeSkill && !activePromptSkill && builtinEngineId === 'kartun2d',
    [activeEnginePkg, activeSkill, activePromptSkill, builtinEngineId],
  );
  const timeline = useMemo(() => {
    if (activeEnginePkg) {
      const width = activeEnginePkg.manifest.lebar;
      const height = activeEnginePkg.manifest.tinggi;
      const fps = activeEnginePkg.manifest.fps;
      const totalSeconds = Math.max(0.1, enginePkgDuration);
      const totalFrames = Math.max(1, Math.round(totalSeconds * fps));
      return {
        starts: enginePkgScenes.map((s) => s.startSeconds),
        totalSeconds,
        totalFrames,
        width,
        height,
        fps,
      };
    }
    if (isKartun2DActive) return kartun2dTimeline;
    return baseTimeline;
  }, [activeEnginePkg, baseTimeline, enginePkgDuration, enginePkgScenes, isKartun2DActive, kartun2dTimeline]);
  const previewSize = useMemo(
    () => computePreviewDimensions(timeline.width, timeline.height, previewQuality),
    [timeline.width, timeline.height, previewQuality],
  );
  const isCurrentAutoSkillSaved = useMemo(() => {
    if (!autoSkill) return false;
    return skills.some((s) => s.id === autoSkill.id && s.engineJs === autoSkill.engineJs);
  }, [autoSkill, skills]);
  const skillSrcDoc = useMemo(
    () => (activeSkill ? buildSkillSandboxSrcDoc(activeSkill.engineJs) : null),
    [activeSkill],
  );
  const effectiveEngineStatus: EngineStatus = activeEnginePkg
    ? enginePkgStatus
    : activeSkill
      ? skillStatus
      : isKartun2DActive
        ? 'ready'
        : engineStatus;
  const effectiveErrorMessage =
    activeEnginePkg || activeSkill ? skillRuntimeError : isKartun2DActive ? null : errorMessage;

  const activeProviderInfo =
    providers.find((p) => p.id === selectedProvider) ?? providers[0];
  const activeProviderLabel = activeProviderInfo?.label ?? 'Gemini';
  const activeModelLabel =
    customModels[selectedProvider]?.find((opt) => opt.id === selectedModel)?.label ??
    activeProviderInfo?.models.find((opt) => opt.id === selectedModel)?.label ??
    selectedModel;

  useEffect(() => {
    activeStoryRef.current = activeStory;
  }, [activeStory]);

  useEffect(() => {
    kartun2dStoryRef.current = kartun2dStory;
  }, [kartun2dStory]);

  useEffect(() => {
    activePageRef.current = activePage;
    setCurrentFrame(frameRef.current);
  }, [activePage]);

  useEffect(() => {
    activeIsSkillRef.current = Boolean(activeSkill || activeEnginePkg || isKartun2DActive);
  }, [activeSkill, activeEnginePkg, isKartun2DActive]);

  useEffect(() => {
    hasStoryRef.current = hasStory;
  }, [hasStory]);

  useEffect(() => {
    if (!isKartun2DActive) return;
    const canvas = skillCanvasRef.current;
    if (!canvas) return;
    const [w, h] = computePreviewDimensions(timeline.width, timeline.height, previewQuality);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!hasStory) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const clamped = Math.max(0, Math.min(frameRef.current, Math.max(0, timeline.totalFrames - 1)));
    renderKartun2DFrame(canvas, kartun2dStory, clamped / Math.max(1, timeline.fps));
  }, [
    hasStory,
    isKartun2DActive,
    kartun2dStory,
    previewQuality,
    timeline.fps,
    timeline.height,
    timeline.totalFrames,
    timeline.width,
  ]);

  useEffect(() => {
    previewQualityRef.current = previewQuality;
  }, [previewQuality]);

  const timelineSceneLabels = useMemo(
    () =>
      activeEnginePkg
        ? enginePkgScenes.map((s) => s.label)
        : isKartun2DActive
          ? kartun2dStory.shots.map((s, i) => s.label || `Adegan ${i + 1}`)
          : activeStory.shots.map((_, i) => `Adegan ${i + 1}`),
    [activeEnginePkg, activeStory.shots, enginePkgScenes, isKartun2DActive, kartun2dStory.shots],
  );

  const notifyFrameSubscribers = useCallback((frame: number) => {
    frameListenersRef.current.forEach((listener) => {
      listener(frame);
    });
  }, []);

  const subscribeFrame = useCallback((listener: (frame: number) => void) => {
    frameListenersRef.current.add(listener);
    return () => {
      frameListenersRef.current.delete(listener);
    };
  }, []);

  const copyActiveCanvasTo = useCallback((target: HTMLCanvasElement | null) => {
    if (!target) return;
    const source = activeIsSkillRef.current
      ? skillCanvasRef.current
      : (document.getElementById('out') as HTMLCanvasElement | null);
    if (!source || source.width <= 0 || source.height <= 0) return;
    if (target.width !== source.width || target.height !== source.height) {
      target.width = source.width;
      target.height = source.height;
    }
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(source, 0, 0, target.width, target.height);
  }, []);

  const effectiveAudioBuffer = arrangedBuffer ?? audioAsset?.buffer ?? null;
  const effectiveAudioUrl = arrangedUrl ?? audioAsset?.url ?? null;
  const effectiveAudioDuration = arrangedBuffer?.duration ?? audioAsset?.durationSeconds ?? 0;

  useEffect(() => {
    effectiveAudioBufferRef.current = effectiveAudioBuffer;
    effectiveAudioDurationRef.current = effectiveAudioDuration;
  }, [effectiveAudioBuffer, effectiveAudioDuration]);

  useEffect(() => {
    sfxClipsRef.current = sfxClips;
  }, [sfxClips]);

  useEffect(() => {
    narratorOffsetRef.current = narratorOffsetSeconds;
    narratorVolumeRef.current = narratorVolume;
    narratorMutedRef.current = narratorMuted;
    const el = audioRef.current;
    if (el) {
      el.volume = clampVolume(narratorVolume);
      el.muted = narratorMuted;
    }
  }, [narratorOffsetSeconds, narratorVolume, narratorMuted]);

  // Cleanup object URLs and active abort controllers on unmount
  useEffect(() => {
    return () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (arrangedUrlRef.current) {
        URL.revokeObjectURL(arrangedUrlRef.current);
      }
      for (const clip of sfxClipsRef.current) {
        URL.revokeObjectURL(clip.asset.url);
      }
      if (scrubRafRef.current !== null) {
        window.cancelAnimationFrame(scrubRafRef.current);
      }
      renderAbortRef.current?.abort();
      generateAbortRef.current?.abort();
      autoAbortRef.current?.abort();
      voAbortRef.current?.abort();
    };
  }, []);

  const refreshProviders = useCallback(async () => {
    const res = await fetchAiProviders();
    if (res.ok) {
      setProviders(res.providers);
    } else if (res.staticHost) {
      setProviders((prev) => prev.map((p) => ({ ...p, configured: false })));
    }
  }, []);

  useEffect(() => {
    void refreshProviders();
  }, [refreshProviders]);

  // Load saved custom skills and v1 engine packages from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    void listStoredSkills()
      .then((items) => {
        if (!cancelled) setSkills(items);
      })
      .catch(() => {
        // IndexedDB unavailable in restricted contexts; built-in engine still works
      });
    void listStoredEnginePackages()
      .then((items) => {
        if (!cancelled) setEnginePackages(items);
      })
      .catch(() => {
        // IndexedDB unavailable in restricted contexts
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load saved projects from IndexedDB on startup (seed starter project if empty)
  useEffect(() => {
    let cancelled = false;
    void listStoredProjects()
      .then(async (items) => {
        if (cancelled) return;
        if (items.length === 0) {
          const starter = createNewProject({
            title: 'Proyek Baru',
            idea: '',
            initialScript: '',
            initialStoryJson: '',
          });
          await saveStoredProject(starter).catch(() => {});
          if (cancelled) return;
          skipNextAutosaveRef.current = true;
          setProjects([starter]);
          setActiveProjectId(starter.id);
          saveActiveProjectId(starter.id);
        } else {
          const savedActive = loadSavedActiveProjectId();
          const chosen = items.find((p) => p.id === savedActive) ?? items[0];
          skipNextAutosaveRef.current = true;
          setProjects(items);
          setActiveProjectId(chosen.id);
          saveActiveProjectId(chosen.id);
        }
        setProjectsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = createNewProject({
            title: 'Proyek Baru',
            idea: '',
            initialStoryJson: '',
          });
          skipNextAutosaveRef.current = true;
          setProjects([fallback]);
          setActiveProjectId(fallback.id);
          setProjectsLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced autosave of active project edits (script, JSON, idea, updatedAt) to IndexedDB
  useEffect(() => {
    if (!projectsLoaded || !activeProjectId || !activeProject) return;
    if (skipNextAutosaveRef.current) {
      skipNextAutosaveRef.current = false;
      return;
    }

    const currentPart = getActivePart(activeProject);
    const activeScript = workspaceMode === 'auto' ? autoScriptText : scriptText;
    const nextEngineId: BuiltinEngineId = builtinEngineId;
    const withPart = updatePartInProject(activeProject, currentPart.id, {
      script: activeScript,
      storyJson: editorText,
    });
    const engineChanged = (activeProject.builtinEngineId ?? 'webgl2') !== nextEngineId;
    const updatedProj = engineChanged
      ? { ...withPart, builtinEngineId: nextEngineId, updatedAt: Date.now() }
      : withPart;
    if (updatedProj === activeProject) return;

    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    setProjectSaveStatus('saving');
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      setProjects((prev) =>
        prev.map((p) => (p.id === updatedProj.id ? updatedProj : p)),
      );
      void saveStoredProject(updatedProj)
        .then(() => setProjectSaveStatus('saved'))
        .catch(() => setProjectSaveStatus('error'));
    }, 450);

    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoScriptText, scriptText, editorText, builtinEngineId, projectsLoaded]);

  // Re-check H.264 WebCodecs encoding support whenever target story size/fps changes
  useEffect(() => {
    let cancelled = false;
    void checkH264Support(timeline.width, timeline.height, timeline.fps).then((res) => {
      if (cancelled) return;
      setH264Supported(res.supported);
      setH264Reason(res.reason ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [timeline.width, timeline.height, timeline.fps]);

  const activeShotIndex = getShotIndexAtFrame(timeline, currentFrame);
  const activeShot = activeStory.shots[activeShotIndex] ?? activeStory.shots[0];
  const isDirty = editorText !== appliedText;

  const pauseAudio = useCallback(() => {
    const el = audioRef.current;
    if (el && !el.paused) {
      el.pause();
    }
    for (const clip of sfxClipsRef.current) {
      const sfxEl = sfxAudioRefs.current[clip.id];
      if (sfxEl && !sfxEl.paused) {
        sfxEl.pause();
      }
    }
  }, []);

  const seekAudioToFrame = useCallback(
    (frameIdx: number) => {
      const targetSec = Math.max(0, frameIdx / timeline.fps);
      const el = audioRef.current;
      const durationSec = effectiveAudioDurationRef.current;
      if (el && effectiveAudioBufferRef.current) {
        const offsetSec = narratorOffsetRef.current;
        const relSec = targetSec - offsetSec;
        el.volume = clampVolume(narratorVolumeRef.current);
        el.muted = narratorMutedRef.current;
        if (relSec >= 0 && relSec < durationSec && !narratorMutedRef.current) {
          el.currentTime = relSec;
        } else {
          if (!el.paused) el.pause();
          el.currentTime = 0;
        }
      }

      for (const clip of sfxClipsRef.current) {
        const sfxEl = sfxAudioRefs.current[clip.id];
        if (!sfxEl) continue;
        sfxEl.volume = clampVolume(clip.volume);
        sfxEl.muted = Boolean(clip.muted);
        const relSec = targetSec - clip.startSeconds;
        if (relSec >= 0 && relSec < clip.asset.durationSeconds && !clip.muted) {
          sfxEl.currentTime = relSec;
        } else {
          if (!sfxEl.paused) sfxEl.pause();
          sfxEl.currentTime = 0;
        }
      }
    },
    [timeline.fps],
  );

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pauseAudio();
    setCurrentFrame(frameRef.current);
  }, [pauseAudio]);

  const drawBitmapToSkillCanvas = useCallback((bitmap: ImageBitmap, width: number, height: number) => {
    const canvas = skillCanvasRef.current;
    if (!canvas) {
      bitmap.close();
      return;
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    bitmap.close();
  }, []);

  const drawFrame = useCallback(
    (frameIdx: number, options?: { silentReact?: boolean }) => {
      const clamped = Math.max(0, Math.min(frameIdx, Math.max(0, timeline.totalFrames - 1)));
      const silentReact = Boolean(options?.silentReact);

      if (activeEnginePkg) {
        const client = enginePkgClientRef.current;
        if (!client) return;
        const seq = ++enginePkgSeqRef.current;
        enginePkgInFlightRef.current = true;
        const tSec = clamped / Math.max(1, timeline.fps);
        void client
          .renderAt(tSec)
          .then((bitmap) => {
            if (seq !== enginePkgSeqRef.current) {
              bitmap.close();
              return;
            }
            drawBitmapToSkillCanvas(bitmap, timeline.width, timeline.height);
            frameRef.current = clamped;
            notifyFrameSubscribers(clamped);
            if (!silentReact) {
              setCurrentFrame(clamped);
            }
          })
          .catch((err) => {
            if (seq !== enginePkgSeqRef.current) return;
            stopPlayback();
            setSkillRuntimeError(
              err instanceof Error ? err.message : 'Gagal menggambar frame pada paket mesin.',
            );
            setEnginePkgStatus('error');
          })
          .finally(() => {
            if (seq === enginePkgSeqRef.current) {
              enginePkgInFlightRef.current = false;
            }
          });
        return;
      }

      if (activeSkill) {
        const client = skillClientRef.current;
        if (!client) return;
        const seq = ++skillRenderSeqRef.current;
        skillInFlightRef.current = true;
        const tSec = clamped / Math.max(1, timeline.fps);
        void client
          .renderAt(tSec)
          .then((bitmap) => {
            if (seq !== skillRenderSeqRef.current) {
              bitmap.close();
              return;
            }
            const targetSize = computePreviewDimensions(
              timeline.width,
              timeline.height,
              previewQualityRef.current,
            );
            drawBitmapToSkillCanvas(bitmap, targetSize[0], targetSize[1]);
            frameRef.current = clamped;
            notifyFrameSubscribers(clamped);
            if (!silentReact) {
              setCurrentFrame(clamped);
            }
          })
          .catch((err) => {
            if (seq !== skillRenderSeqRef.current) return;
            stopPlayback();
            const msg =
              err instanceof Error
                ? `Gagal menggambar frame skill: ${err.message}`
                : 'Terjadi kesalahan saat menggambar frame pada mesin skill.';
            setSkillRuntimeError(msg);
            setSkillStatus('error');
          })
          .finally(() => {
            if (seq === skillRenderSeqRef.current) {
              skillInFlightRef.current = false;
            }
          });
        return;
      }

      if (isKartun2DActive) {
        const canvas = skillCanvasRef.current;
        if (!canvas) return;
        const [w, h] = computePreviewDimensions(
          timeline.width,
          timeline.height,
          previewQualityRef.current,
        );
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        renderKartun2DFrame(canvas, kartun2dStoryRef.current, clamped / Math.max(1, timeline.fps));
        frameRef.current = clamped;
        notifyFrameSubscribers(clamped);
        if (!silentReact) {
          setCurrentFrame(clamped);
        }
        return;
      }

      const engine = engineRef.current;
      if (!engine || typeof engine.renderFrame !== 'function') return;

      try {
        engine.renderFrame(clamped);
        frameRef.current = clamped;
        notifyFrameSubscribers(clamped);
        if (!silentReact) {
          setCurrentFrame(clamped);
        }
      } catch (err) {
        stopPlayback();
        setEngineStatus('error');
        setErrorMessage(
          err instanceof Error
            ? `Gagal menggambar frame: ${err.message}`
            : 'Terjadi galat saat menggambar frame pada mesin WebGL2.',
        );
      }
    },
    [
      activeEnginePkg,
      activeSkill,
      drawBitmapToSkillCanvas,
      isKartun2DActive,
      notifyFrameSubscribers,
      stopPlayback,
      timeline.fps,
      timeline.height,
      timeline.totalFrames,
      timeline.width,
    ],
  );

  const bootstrapEngine = useCallback(async () => {
    stopPlayback();
    setEngineStatus('loading');
    setErrorMessage(null);
    setFontStatus('loading');

    const rawCaps = detectBrowserCapabilities();
    const initialReport = evaluateCapabilities(rawCaps, 'loading');
    setCapabilities(initialReport);

    if (!initialReport.canRunStage1) {
      setFontStatus('fallback');
      setCapabilities(evaluateCapabilities(rawCaps, 'fallback'));
      setEngineStatus('error');
      setErrorMessage(initialReport.blockingErrors[0] ?? 'Browser tidak mendukung WebGL2.');
      return;
    }

    try {
      const loadedFont = await loadMontserrat800(5000);
      setFontStatus(loadedFont);
      setCapabilities(evaluateCapabilities(rawCaps, loadedFont));

      const engine = await loadEngineScript();
      engineRef.current = engine;

      const currentStory = activeStoryRef.current;
      const currentTl = computeStoryTimeline(currentStory);
      const targetPreview = computePreviewDimensions(
        currentTl.width,
        currentTl.height,
        previewQualityRef.current,
      );

      engine.init?.(targetPreview[0], targetPreview[1]);
      lastInitSizeRef.current = targetPreview;

      if (hasStoryRef.current) {
        const count = engine.setStory?.(currentStory) ?? currentTl.totalFrames;
        if (!count || count <= 0) {
          throw new Error('Cerita tidak memiliki durasi frame yang valid.');
        }

        const startFrame = getSafeShotPreviewFrame(currentStory, currentTl, 0);
        engine.renderFrame?.(startFrame);
        frameRef.current = startFrame;
        setCurrentFrame(startFrame);
      } else {
        const outCanvas = document.getElementById('out') as HTMLCanvasElement | null;
        const gl =
          (outCanvas?.getContext('webgl2') as WebGL2RenderingContext | null) ??
          (outCanvas?.getContext('webgl') as WebGLRenderingContext | null);
        if (gl) {
          gl.clearColor(0.043, 0.051, 0.059, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        frameRef.current = 0;
        setCurrentFrame(0);
      }
      setEngineStatus('ready');
    } catch (err) {
      setEngineStatus('error');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan mesin animasi WebGL2 di browser ini.',
      );
    }
  }, [stopPlayback]);

  const hasSelectedMode = uiMode !== null;

  useEffect(() => {
    if (!hasSelectedMode) return;
    void bootstrapEngine();
    return () => {
      stopPlayback();
    };
  }, [bootstrapEngine, stopPlayback, hasSelectedMode]);

  // Initialize sandboxed iframe whenever a custom skill is selected
  useEffect(() => {
    if (!activeSkill) {
      skillClientRef.current?.dispose();
      skillClientRef.current = null;
      setSkillStatus('idle');
      setSkillRuntimeError(null);
      return;
    }

    const iframe = skillIframeRef.current;
    if (!iframe) return;

    stopPlayback();
    setSkillStatus('loading');
    setSkillRuntimeError(null);

    const rawJsonToLoad = skillStoryOverrideRef.current ?? activeSkill.sampleJson;
    skillStoryOverrideRef.current = null;
    const parsed = validateBasicSkillStory(rawJsonToLoad);
    if (!parsed.ok) {
      setSkillRuntimeError(`JSON cerita skill tidak valid: ${parsed.error.message}`);
      setSkillStatus('error');
      return;
    }

    const storyObj = parsed.story as unknown as Story;
    const formatted = JSON.stringify(storyObj, null, 2);
    setUploadedFileName(null);
    setEditorText(formatted);
    setAppliedText(formatted);
    setValidationError(null);
    setActiveStory(storyObj);
    activeStoryRef.current = storyObj;
    frameRef.current = 0;
    setCurrentFrame(0);
    setApplyNotice(`Skill "${activeSkill.name}" dipilih (${parsed.totalSeconds.toFixed(1)} dtk, ${parsed.totalFrames} frame).`);

    let cancelled = false;
    const client = new SkillSandboxClient(iframe, (runtimeErr) => {
      if (cancelled) return;
      stopPlayback();
      setSkillRuntimeError(runtimeErr);
      setSkillStatus('error');
    });
    skillClientRef.current = client;

    const targetPreview = computePreviewDimensions(
      parsed.width,
      parsed.height,
      previewQualityRef.current,
    );

    void client
      .init(storyObj, targetPreview[0], targetPreview[1])
      .then(async () => {
        if (cancelled) return;
        const bitmap = await client.renderAt(0);
        if (cancelled) {
          bitmap.close();
          return;
        }
        drawBitmapToSkillCanvas(bitmap, targetPreview[0], targetPreview[1]);
        hasStoryRef.current = true;
        setHasStory(true);
        frameRef.current = 0;
        setCurrentFrame(0);
        setSkillStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setSkillRuntimeError(
          err instanceof Error ? err.message : 'Gagal menjalankan engine skill.',
        );
        setSkillStatus('error');
      });

    return () => {
      cancelled = true;
      client.dispose();
      if (skillClientRef.current === client) {
        skillClientRef.current = null;
      }
    };
  }, [activeSkill, autoSkillRev, drawBitmapToSkillCanvas, stopPlayback]);

  // Initialize sandboxed iframe whenever a new-format v1 engine package is selected
  useEffect(() => {
    if (!activeEnginePkg) {
      enginePkgClientRef.current?.dispose();
      enginePkgClientRef.current = null;
      setEnginePkgStatus('idle');
      setEnginePkgExportSupport(null);
      return;
    }

    const iframe = enginePkgIframeRef.current;
    if (!iframe) return;

    stopPlayback();
    setEnginePkgStatus('loading');
    setSkillRuntimeError(null);

    let parsedSample: unknown;
    try {
      parsedSample = JSON.parse(activeEnginePkg.sampleJson);
    } catch (err) {
      setSkillRuntimeError(
        err instanceof Error
          ? `${activeEnginePkg.manifest.contoh} tidak valid: ${err.message}`
          : `${activeEnginePkg.manifest.contoh} tidak valid.`,
      );
      setEnginePkgStatus('error');
      return;
    }

    const formatted = JSON.stringify(parsedSample, null, 2);
    setUploadedFileName(null);
    setEditorText(formatted);
    setAppliedText(formatted);
    setValidationError(null);
    setEnginePkgStory(parsedSample);
    frameRef.current = 0;
    setCurrentFrame(0);

    let cancelled = false;
    const client = new EnginePackageSandboxClient(iframe, activeEnginePkg.engineJs);
    enginePkgClientRef.current = client;

    void checkEnginePackageExportSupport(
      activeEnginePkg.manifest.lebar,
      activeEnginePkg.manifest.tinggi,
      activeEnginePkg.manifest.fps,
    ).then((sup) => {
      if (!cancelled) setEnginePkgExportSupport(sup);
    });

    void client
      .muat(parsedSample)
      .then(async ({ durasi }) => {
        if (cancelled) return;
        setEnginePkgDuration(durasi);
        const bitmap = await client.renderAt(0);
        if (cancelled) {
          bitmap.close();
          return;
        }
        drawBitmapToSkillCanvas(
          bitmap,
          activeEnginePkg.manifest.lebar,
          activeEnginePkg.manifest.tinggi,
        );
        hasStoryRef.current = true;
        setHasStory(true);
        frameRef.current = 0;
        setCurrentFrame(0);
        setEnginePkgStatus('ready');
        const frames = Math.max(1, Math.round(durasi * activeEnginePkg.manifest.fps));
        setApplyNotice(
          `Paket "${activeEnginePkg.name}" aktif (${activeEnginePkg.manifest.lebar}×${activeEnginePkg.manifest.tinggi}, ${activeEnginePkg.manifest.fps} FPS, ${durasi.toFixed(1)} dtk, ${frames} frame).`,
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setSkillRuntimeError(
          err instanceof Error ? err.message : 'Gagal memuat paket mesin.',
        );
        setEnginePkgStatus('error');
      });

    return () => {
      cancelled = true;
      client.dispose();
      if (enginePkgClientRef.current === client) {
        enginePkgClientRef.current = null;
      }
    };
  }, [activeEnginePkg, drawBitmapToSkillCanvas, stopPlayback]);

  // Real-time requestAnimationFrame playback loop synced with narrator audio
  useEffect(() => {
    if (!isPlaying || effectiveEngineStatus !== 'ready' || isRendering) return;

    let cancelled = false;
    const startSec = frameRef.current / timeline.fps;
    const startWallTime = performance.now() - startSec * 1000;
    const minIntervalMs = computeMinPreviewIntervalMs(timeline.fps, previewFpsCap);
    let lastDrawNow = performance.now() - minIntervalMs;

    // Start narrator audio and active SFX clips alongside preview
    const audioEl = audioRef.current;
    const hasEffectiveAudio = Boolean(effectiveAudioBufferRef.current);
    const currentAudioDuration = effectiveAudioDurationRef.current;
    if (audioEl && hasEffectiveAudio) {
      audioEl.volume = clampVolume(narratorVolumeRef.current);
      audioEl.muted = narratorMutedRef.current;
      const relStart = startSec - narratorOffsetRef.current;
      if (relStart >= 0 && relStart < currentAudioDuration && !narratorMutedRef.current) {
        audioEl.currentTime = relStart;
        void audioEl.play().catch(() => {
          // Ignore autoplay restriction if triggered programmatically
        });
      } else {
        audioEl.pause();
      }
    }

    for (const clip of sfxClipsRef.current) {
      const sfxEl = sfxAudioRefs.current[clip.id];
      if (!sfxEl) continue;
      sfxEl.volume = clampVolume(clip.volume);
      sfxEl.muted = Boolean(clip.muted);
      const relSec = startSec - clip.startSeconds;
      if (relSec >= 0 && relSec < clip.asset.durationSeconds && !clip.muted) {
        sfxEl.currentTime = relSec;
        void sfxEl.play().catch(() => {});
      } else {
        sfxEl.pause();
      }
    }

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsedMs = now - startWallTime;
      const prevFrame = frameRef.current;
      const targetFrame = computePlaybackFrame(elapsedMs, timeline.fps, timeline.totalFrames, true);
      const currentSec = targetFrame / timeline.fps;
      const prevSec = prevFrame / timeline.fps;
      const looped = targetFrame < prevFrame;

      // Sync narrator audio offset, mute, volume, cue entry, exit, and loop
      if (audioEl && hasEffectiveAudio) {
        audioEl.volume = clampVolume(narratorVolumeRef.current);
        audioEl.muted = narratorMutedRef.current;
        const nStart = narratorOffsetRef.current;
        const nEnd = nStart + currentAudioDuration;
        const nInWindow = !narratorMutedRef.current && currentSec >= nStart && currentSec < nEnd;
        const nWasInWindow = prevSec >= nStart && prevSec < nEnd;
        if (nInWindow && (looped || !nWasInWindow || audioEl.paused)) {
          audioEl.currentTime = Math.max(0, currentSec - nStart);
          void audioEl.play().catch(() => {});
        } else if (!nInWindow && !audioEl.paused) {
          audioEl.pause();
        }
      }

      // Sync SFX clips cleanly on loop, mute, cue entry, and exit
      for (const clip of sfxClipsRef.current) {
        const sfxEl = sfxAudioRefs.current[clip.id];
        if (!sfxEl) continue;
        sfxEl.volume = clampVolume(clip.volume);
        sfxEl.muted = Boolean(clip.muted);
        const start = clip.startSeconds;
        const end = start + clip.asset.durationSeconds;
        const inWindow = !clip.muted && currentSec >= start && currentSec < end;
        const wasInWindow = prevSec >= start && prevSec < end;

        if (inWindow && (looped || !wasInWindow)) {
          sfxEl.currentTime = Math.max(0, currentSec - start);
          void sfxEl.play().catch(() => {});
        } else if (!inWindow && !sfxEl.paused) {
          sfxEl.pause();
        }
      }
      const skillBusy = Boolean(
        (activeSkill && skillInFlightRef.current) ||
          (activeEnginePkg && enginePkgInFlightRef.current),
      );
      if (
        !skillBusy &&
        targetFrame !== prevFrame &&
        (minIntervalMs <= 0 || looped || now - lastDrawNow >= minIntervalMs)
      ) {
        lastDrawNow = now;
        drawFrame(targetFrame, { silentReact: activePageRef.current === 'timeline' });
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pauseAudio();
    };
  }, [
    activeEnginePkg,
    activeSkill,
    drawFrame,
    effectiveEngineStatus,
    isPlaying,
    isRendering,
    pauseAudio,
    previewFpsCap,
    timeline.fps,
    timeline.totalFrames,
  ]);

  const applyStoryText = useCallback(
    (rawText: string, sourceLabel?: string) => {
      if (isRendering) return;

      if (activeEnginePkg) {
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawText);
        } catch (err) {
          setValidationError({
            message:
              err instanceof Error
                ? `Format JSON tidak sah: ${err.message}`
                : 'Format JSON tidak sah.',
            location: 'Sintaks JSON',
          });
          setApplyNotice(null);
          return;
        }
        const client = enginePkgClientRef.current;
        if (!client) {
          setValidationError({
            message: 'Sandbox paket mesin belum siap.',
            location: activeEnginePkg.name,
          });
          return;
        }
        stopPlayback();
        setSkillRuntimeError(null);
        void client
          .muat(parsedJson)
          .then(async ({ durasi }) => {
            setEnginePkgDuration(durasi);
            setEnginePkgStory(parsedJson);
            const bitmap = await client.renderAt(0);
            drawBitmapToSkillCanvas(
              bitmap,
              activeEnginePkg.manifest.lebar,
              activeEnginePkg.manifest.tinggi,
            );
            hasStoryRef.current = true;
            setHasStory(true);
            setValidationError(null);
            setAppliedText(rawText);
            frameRef.current = 0;
            setCurrentFrame(0);
            setEnginePkgStatus('ready');
            const frames = Math.max(1, Math.round(durasi * activeEnginePkg.manifest.fps));
            const prefix = sourceLabel ? `${sourceLabel} diterapkan` : 'Cerita diterapkan';
            setApplyNotice(`${prefix} (${durasi.toFixed(1)} dtk, ${frames} frame).`);
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'Error dari mesin.';
            setSkillRuntimeError(msg);
            setValidationError({ message: msg, location: activeEnginePkg.name });
            setApplyNotice(null);
          });
        return;
      }

      if (activeSkill) {
        const basic = validateBasicSkillStory(rawText);
        if (!basic.ok) {
          setValidationError({
            message: basic.error.message,
            location: basic.error.location,
          });
          setApplyNotice(null);
          return;
        }
        const client = skillClientRef.current;
        if (!client || skillStatus !== 'ready') {
          setValidationError({
            message: 'Engine skill belum siap atau mengalami error.',
            location: activeSkill.name,
          });
          return;
        }
        stopPlayback();
        const nextStory = basic.story as unknown as Story;
        const previewTarget = computePreviewDimensions(
          basic.width,
          basic.height,
          previewQualityRef.current,
        );
        setSkillRuntimeError(null);
        void client
          .init(nextStory, previewTarget[0], previewTarget[1])
          .then(async () => {
            const bitmap = await client.renderAt(0);
            drawBitmapToSkillCanvas(bitmap, previewTarget[0], previewTarget[1]);
            hasStoryRef.current = true;
            setHasStory(true);
            setValidationError(null);
            setActiveStory(nextStory);
            activeStoryRef.current = nextStory;
            setAppliedText(rawText);
            frameRef.current = 0;
            setCurrentFrame(0);
            const prefix = sourceLabel ? `${sourceLabel} diterapkan` : 'JSON skill diterapkan';
            setApplyNotice(
              `${prefix} (${basic.totalSeconds.toFixed(1)} dtk, ${basic.totalFrames} frame).`,
            );
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'Error dari mesin skill.';
            setSkillRuntimeError(msg);
            setValidationError({ message: msg, location: activeSkill.name });
            setApplyNotice(null);
          });
        return;
      }

      if (isKartun2DActive) {
        const parsed2d = parseAndValidateKartun2DStory(rawText);
        if (!parsed2d.ok) {
          setValidationError({
            message: parsed2d.error.message,
            location: parsed2d.error.location,
            snippet: parsed2d.error.snippet,
          });
          setApplyNotice(null);
          return;
        }
        stopPlayback();
        const next2d = parsed2d.story;
        const nextTl = parsed2d.timeline;
        const previewFrame = getSafeKartun2DPreviewFrame(next2d, nextTl, 0);
        const canvas = skillCanvasRef.current;
        if (canvas) {
          const [pw, ph] = computePreviewDimensions(
            nextTl.width,
            nextTl.height,
            previewQualityRef.current,
          );
          if (canvas.width !== pw || canvas.height !== ph) {
            canvas.width = pw;
            canvas.height = ph;
          }
          renderKartun2DFrame(canvas, next2d, previewFrame / Math.max(1, nextTl.fps));
        }
        kartun2dStoryRef.current = next2d;
        setKartun2dStory(next2d);
        hasStoryRef.current = true;
        setHasStory(true);
        setValidationError(null);
        setAppliedText(rawText);
        frameRef.current = previewFrame;
        setCurrentFrame(previewFrame);
        notifyFrameSubscribers(previewFrame);
        const prefix = sourceLabel ? `${sourceLabel} diterapkan` : 'Cerita Kartun 2D diterapkan';
        setApplyNotice(`${prefix} (${nextTl.fps} FPS, ${nextTl.totalFrames} frame).`);
        return;
      }

      const result = parseAndValidateStory(rawText);
      if (!result.ok) {
        setValidationError(result.error);
        setApplyNotice(null);
        return;
      }

      const engine = engineRef.current;
      if (!engine || engineStatus !== 'ready') {
        setValidationError({
          message: 'Mesin animasi belum siap. Tunggu hingga pratinjau selesai dimuat.',
          location: 'Mesin WebGL2',
        });
        return;
      }

      stopPlayback();

      const nextStory = result.story;
      const nextTl = computeStoryTimeline(nextStory);
      const nextPreviewSize = computePreviewDimensions(
        nextTl.width,
        nextTl.height,
        previewQualityRef.current,
      );
      const previewSizeChanged = didResolutionChange(lastInitSizeRef.current, nextPreviewSize);

      try {
        if (previewSizeChanged) {
          engine.init?.(nextPreviewSize[0], nextPreviewSize[1]);
          lastInitSizeRef.current = nextPreviewSize;
        }

        const totalFrames = engine.setStory?.(nextStory) ?? nextTl.totalFrames;
        if (!totalFrames || totalFrames <= 0) {
          setValidationError({
            message: 'Total frame bernilai 0. Periksa kembali nilai "durasi" dan "fps".',
            location: 'shots',
          });
          return;
        }

        const previewFrame = getSafeShotPreviewFrame(nextStory, nextTl, 0);
        engine.renderFrame?.(previewFrame);

        hasStoryRef.current = true;
        setHasStory(true);
        setValidationError(null);
        setActiveStory(nextStory);
        activeStoryRef.current = nextStory;
        setAppliedText(rawText);
        frameRef.current = previewFrame;
        setCurrentFrame(previewFrame);

        const prefix = sourceLabel ? `${sourceLabel} diterapkan` : 'Cerita diterapkan';
        const resizeNote = previewSizeChanged
          ? ` · kanvas ${nextPreviewSize[0]}×${nextPreviewSize[1]}`
          : '';
        setApplyNotice(`${prefix} (${nextTl.fps} FPS, ${totalFrames} frame${resizeNote}).`);
      } catch (err) {
        setValidationError({
          message:
            err instanceof Error
              ? `Gagal menerapkan cerita ke mesin: ${err.message}`
              : 'Mesin menolak JSON cerita ini.',
          location: 'Mesin WebGL2',
        });
        setApplyNotice(null);
      }
    },
    [
      activeEnginePkg,
      activeSkill,
      drawBitmapToSkillCanvas,
      engineStatus,
      isKartun2DActive,
      isRendering,
      notifyFrameSubscribers,
      skillStatus,
      stopPlayback,
    ],
  );

  const handleSelectPreviewQuality = (nextQuality: PreviewQuality) => {
    if (effectiveEngineStatus !== 'ready' || isRendering || nextQuality === previewQuality) return;
    if (activeEnginePkg) {
      setPreviewQuality(nextQuality);
      return;
    }
    stopPlayback();
    const nextSize = computePreviewDimensions(timeline.width, timeline.height, nextQuality);

    if (activeSkill) {
      const client = skillClientRef.current;
      if (!client) return;
      void client
        .init(activeStory, nextSize[0], nextSize[1])
        .then(async () => {
          const bitmap = await client.renderAt(frameRef.current / Math.max(1, timeline.fps));
          drawBitmapToSkillCanvas(bitmap, nextSize[0], nextSize[1]);
          setPreviewQuality(nextQuality);
        })
        .catch((err) => {
          setSkillRuntimeError(
            err instanceof Error ? err.message : 'Gagal mengganti resolusi pratinjau skill.',
          );
          setSkillStatus('error');
        });
      return;
    }

    if (isKartun2DActive) {
      const canvas = skillCanvasRef.current;
      if (canvas) {
        canvas.width = nextSize[0];
        canvas.height = nextSize[1];
        if (hasStoryRef.current) {
          renderKartun2DFrame(
            canvas,
            kartun2dStoryRef.current,
            frameRef.current / Math.max(1, timeline.fps),
          );
        } else {
          canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
      setPreviewQuality(nextQuality);
      return;
    }

    const engine = engineRef.current;
    if (!engine) return;

    try {
      if (didResolutionChange(lastInitSizeRef.current, nextSize)) {
        engine.init?.(nextSize[0], nextSize[1]);
        lastInitSizeRef.current = nextSize;
      }
      if (hasStoryRef.current) {
        engine.setStory?.(activeStory);
        engine.renderFrame?.(frameRef.current);
      }
      setPreviewQuality(nextQuality);
    } catch (err) {
      setEngineStatus('error');
      setErrorMessage(
        err instanceof Error ? `Gagal mengganti resolusi pratinjau: ${err.message}` : 'Gagal mengganti resolusi pratinjau.',
      );
    }
  };

  const clearArrangedAudio = useCallback(() => {
    if (arrangedUrlRef.current) {
      URL.revokeObjectURL(arrangedUrlRef.current);
      arrangedUrlRef.current = null;
    }
    setArrangedUrl(null);
    setArrangedBuffer(null);
    setArrangeNotice(null);
  }, []);

  const handleUploadAudio = async (file: File) => {
    if (isRendering) return;
    stopPlayback();
    setAudioError(null);
    setIsDecodingAudio(true);

    try {
      const asset = await decodeAudioFile(file);
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      clearArrangedAudio();
      audioUrlRef.current = asset.url;
      setAudioAsset(asset);
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : 'Gagal memuat file audio narator.',
      );
    } finally {
      setIsDecodingAudio(false);
    }
  };

  const handleRemoveAudio = () => {
    if (isRendering) return;
    stopPlayback();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    clearArrangedAudio();
    setAudioAsset(null);
    setNarratorOffsetSeconds(0);
    setNarratorVolume(1);
    setNarratorMuted(false);
    setAudioError(null);
  };

  const resolveCurrentAutoSyncTemplate = (): unknown => {
    const tryParse = (raw: string | undefined | null): unknown => {
      if (!raw || !raw.trim()) return null;
      try {
        const parsed = JSON.parse(raw) as unknown;
        return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
          ? parsed
          : null;
      } catch {
        return null;
      }
    };

    if (activeEnginePkg) {
      return tryParse(appliedText) ?? tryParse(activeEnginePkg.sampleJson);
    }
    if (activeSkill) {
      return tryParse(appliedText) ?? tryParse(activeSkill.sampleJson);
    }
    if (isKartun2DActive) {
      return tryParse(appliedText) ?? kartun2dStoryRef.current;
    }
    return hasStoryRef.current ? tryParse(appliedText) ?? activeStoryRef.current : null;
  };

  const applyAutoSyncToActiveEngine = (
    formattedJson: string,
    nextObj: Record<string, unknown>,
    options: { resetToStart: boolean; autoPlay: boolean; data: AutoSyncData },
  ) => {
    const { resetToStart, autoPlay, data } = options;
    const triggerAutoPlay = () => {
      if (!autoPlay) return;
      window.setTimeout(() => {
        frameRef.current = 0;
        setCurrentFrame(0);
        notifyFrameSubscribers(0);
        setIsPlaying(true);
      }, 90);
    };

    // 1. Active Engine Package v1 sandbox — keep package active!
    if (activeEnginePkg) {
      const client = enginePkgClientRef.current;
      if (!client) {
        setValidationError({
          message: 'Sandbox paket mesin belum siap.',
          location: activeEnginePkg.name,
        });
        return;
      }
      setSkillRuntimeError(null);
      void client
        .muat(nextObj)
        .then(async ({ durasi }) => {
          setEnginePkgDuration(durasi);
          setEnginePkgStory(nextObj);
          const targetSec = resetToStart ? 0 : frameRef.current / Math.max(1, activeEnginePkg.manifest.fps);
          const bitmap = await client.renderAt(Math.max(0, Math.min(targetSec, durasi)));
          drawBitmapToSkillCanvas(
            bitmap,
            activeEnginePkg.manifest.lebar,
            activeEnginePkg.manifest.tinggi,
          );
          hasStoryRef.current = true;
          setHasStory(true);
          setValidationError(null);
          setAppliedText(formattedJson);
          if (resetToStart) {
            frameRef.current = 0;
            setCurrentFrame(0);
            notifyFrameSubscribers(0);
          }
          setEnginePkgStatus('ready');
          if (resetToStart) {
            setApplyNotice(
              `Sinkron Otomatis diterapkan mengikuti "${activeEnginePkg.name}" (${data.rows.length} baris, ${data.beats.length} beat, ${durasi.toFixed(1)} dtk).`,
            );
          }
          triggerAutoPlay();
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Error dari paket mesin.';
          setSkillRuntimeError(msg);
          setValidationError({ message: msg, location: activeEnginePkg.name });
        });
      return;
    }

    // 2. Active Skill sandbox — keep skill active and render using skill's own engine.js!
    if (activeSkill) {
      const basic = validateBasicSkillStory(formattedJson);
      if (!basic.ok) {
        setValidationError({
          message: basic.error.message,
          location: basic.error.location,
        });
        return;
      }
      const client = skillClientRef.current;
      if (!client || skillStatus !== 'ready') {
        setValidationError({
          message: 'Engine skill belum siap atau mengalami error.',
          location: activeSkill.name,
        });
        return;
      }
      const nextStory = basic.story as unknown as Story;
      const previewTarget = computePreviewDimensions(
        basic.width,
        basic.height,
        previewQualityRef.current,
      );
      setSkillRuntimeError(null);
      void client
        .init(nextStory, previewTarget[0], previewTarget[1])
        .then(async () => {
          const targetSec = resetToStart ? 0 : frameRef.current / Math.max(1, basic.fps);
          const clampedSec = Math.max(0, Math.min(targetSec, basic.totalSeconds));
          const bitmap = await client.renderAt(clampedSec);
          drawBitmapToSkillCanvas(bitmap, previewTarget[0], previewTarget[1]);
          hasStoryRef.current = true;
          setHasStory(true);
          setValidationError(null);
          setActiveStory(nextStory);
          activeStoryRef.current = nextStory;
          setAppliedText(formattedJson);
          if (resetToStart) {
            frameRef.current = 0;
            setCurrentFrame(0);
            notifyFrameSubscribers(0);
            setApplyNotice(
              `Sinkron Otomatis diterapkan mengikuti Skill "${activeSkill.name}" (${data.rows.length} baris, ${data.beats.length} beat, ${basic.totalSeconds.toFixed(1)} dtk).`,
            );
          }
          triggerAutoPlay();
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Error dari mesin skill.';
          setSkillRuntimeError(msg);
          setValidationError({ message: msg, location: activeSkill.name });
        });
      return;
    }

    // 3. Built-in Kartun 2D — keep Kartun 2D active!
    if (isKartun2DActive) {
      const parsed2d = parseAndValidateKartun2DStory(formattedJson);
      if (!parsed2d.ok) {
        setValidationError({
          message: parsed2d.error.message,
          location: parsed2d.error.location,
          snippet: parsed2d.error.snippet,
        });
        return;
      }
      const next2d = parsed2d.story;
      const nextTl = parsed2d.timeline;
      const targetFrame = resetToStart
        ? 0
        : Math.max(0, Math.min(frameRef.current, Math.max(0, nextTl.totalFrames - 1)));
      const canvas = skillCanvasRef.current;
      if (canvas) {
        const [pw, ph] = computePreviewDimensions(
          nextTl.width,
          nextTl.height,
          previewQualityRef.current,
        );
        if (canvas.width !== pw || canvas.height !== ph) {
          canvas.width = pw;
          canvas.height = ph;
        }
        renderKartun2DFrame(canvas, next2d, targetFrame / Math.max(1, nextTl.fps));
      }
      kartun2dStoryRef.current = next2d;
      setKartun2dStory(next2d);
      hasStoryRef.current = true;
      setHasStory(true);
      setValidationError(null);
      setAppliedText(formattedJson);
      if (resetToStart) {
        frameRef.current = 0;
        setCurrentFrame(0);
        notifyFrameSubscribers(0);
        setApplyNotice(
          `Sinkron Otomatis diterapkan mengikuti Kartun 2D (${data.rows.length} baris, ${nextTl.totalSeconds.toFixed(1)} dtk).`,
        );
      }
      triggerAutoPlay();
      return;
    }

    // 4. Built-in WebGL2 (only when no skill / package / Kartun 2D is active)
    const validated = parseAndValidateStory(formattedJson);
    if (!validated.ok) {
      setValidationError(validated.error);
      return;
    }
    const nextStory = validated.story;
    const nextTl = computeStoryTimeline(nextStory);
    const nextPreviewSize = computePreviewDimensions(
      nextTl.width,
      nextTl.height,
      previewQualityRef.current,
    );
    const targetFrame = resetToStart
      ? 0
      : Math.max(0, Math.min(frameRef.current, Math.max(0, nextTl.totalFrames - 1)));
    const engine = engineRef.current;

    if (engine && engineStatus === 'ready') {
      try {
        if (didResolutionChange(lastInitSizeRef.current, nextPreviewSize)) {
          engine.init?.(nextPreviewSize[0], nextPreviewSize[1]);
          lastInitSizeRef.current = nextPreviewSize;
        }
        const totalFrames = engine.setStory?.(nextStory) ?? nextTl.totalFrames;
        engine.renderFrame?.(targetFrame);
        hasStoryRef.current = true;
        setHasStory(true);
        setValidationError(null);
        setActiveStory(nextStory);
        activeStoryRef.current = nextStory;
        setAppliedText(formattedJson);
        if (resetToStart) {
          frameRef.current = 0;
          setCurrentFrame(0);
          notifyFrameSubscribers(0);
          setApplyNotice(
            `Sinkron Otomatis diterapkan (${data.rows.length} baris, ${data.beats.length} beat, ${totalFrames} frame).`,
          );
        }
        triggerAutoPlay();
      } catch (err) {
        setValidationError({
          message:
            err instanceof Error
              ? `Gagal menerapkan Sinkron Otomatis ke mesin: ${err.message}`
              : 'Mesin menolak hasil Sinkron Otomatis.',
          location: 'Mesin WebGL2',
        });
      }
    } else {
      hasStoryRef.current = true;
      setHasStory(true);
      setActiveStory(nextStory);
      activeStoryRef.current = nextStory;
      setAppliedText(formattedJson);
      if (resetToStart) {
        frameRef.current = 0;
        setCurrentFrame(0);
        notifyFrameSubscribers(0);
        setApplyNotice('Sinkron Otomatis disimpan ke Naskah & JSON.');
      }
    }
  };

  const handleAutoSyncComplete = (payload: {
    asset: NarratorAudioAsset;
    data: AutoSyncData;
    fileName: string;
    autoPlay: boolean;
  }) => {
    if (isRendering) return;
    stopPlayback();

    if (audioUrlRef.current && audioUrlRef.current !== payload.asset.url) {
      URL.revokeObjectURL(audioUrlRef.current);
    }
    clearArrangedAudio();
    audioUrlRef.current = payload.asset.url;
    setAudioAsset(payload.asset);
    setNarratorOffsetSeconds(0);
    setNarratorVolume(1);
    setNarratorMuted(false);
    setAudioError(null);

    // Sync refs immediately so auto-play starts locked to the uploaded song
    effectiveAudioBufferRef.current = payload.asset.buffer;
    effectiveAudioDurationRef.current = payload.asset.durationSeconds;
    narratorOffsetRef.current = 0;
    narratorVolumeRef.current = 1;
    narratorMutedRef.current = false;

    const template = resolveCurrentAutoSyncTemplate();
    const mergedObj = mergeAutoSyncIntoTemplate(template, payload.data, {
      kartun2d: isKartun2DActive,
    });
    const formattedJson = JSON.stringify(mergedObj, null, 2);

    setEditorText(formattedJson);
    setRenderResult(null);
    setRenderState('idle');
    setRenderError(null);

    applyAutoSyncToActiveEngine(formattedJson, mergedObj, {
      resetToStart: true,
      autoPlay: payload.autoPlay,
      data: payload.data,
    });
  };

  const handleAutoSyncUpdate = (data: AutoSyncData) => {
    if (isRendering) return;
    const template = resolveCurrentAutoSyncTemplate();
    const mergedObj = mergeAutoSyncIntoTemplate(template, data, {
      kartun2d: isKartun2DActive,
    });
    const formattedJson = JSON.stringify(mergedObj, null, 2);
    setEditorText(formattedJson);

    applyAutoSyncToActiveEngine(formattedJson, mergedObj, {
      resetToStart: false,
      autoPlay: false,
      data,
    });
  };

  const handleReplayWithSong = () => {
    if (isRendering || !hasStoryRef.current) return;
    stopPlayback();
    frameRef.current = 0;
    setCurrentFrame(0);
    notifyFrameSubscribers(0);
    if (activeEnginePkg && enginePkgClientRef.current) {
      void enginePkgClientRef.current.renderAt(0).then((bmp) => {
        drawBitmapToSkillCanvas(bmp, activeEnginePkg.manifest.lebar, activeEnginePkg.manifest.tinggi);
      });
    } else if (activeSkill && skillClientRef.current) {
      void skillClientRef.current.renderAt(0).then((bmp) => {
        const sz = computePreviewDimensions(timeline.width, timeline.height, previewQualityRef.current);
        drawBitmapToSkillCanvas(bmp, sz[0], sz[1]);
      });
    } else if (isKartun2DActive && skillCanvasRef.current && kartun2dStoryRef.current) {
      renderKartun2DFrame(skillCanvasRef.current, kartun2dStoryRef.current, 0);
    } else if (engineRef.current && engineStatus === 'ready') {
      engineRef.current.renderFrame?.(0);
    }
    window.setTimeout(() => {
      setIsPlaying(true);
    }, 40);
  };

  const registerSfxAudioRef = useCallback((id: string, el: HTMLAudioElement | null) => {
    if (el) {
      sfxAudioRefs.current[id] = el;
    } else {
      delete sfxAudioRefs.current[id];
    }
  }, []);

  const handleUploadSfx = async (file: File) => {
    if (isRendering) return;
    stopPlayback();
    setSfxError(null);
    setIsDecodingSfx(true);

    try {
      const asset = await decodeAudioFile(file);
      const currentPlayhead = frameRef.current / timeline.fps;
      const defaultStart =
        frameRef.current > 0
          ? Number(clampSfxStartSeconds(currentPlayhead, timeline.totalSeconds).toFixed(1))
          : 0;
      const clipId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      setSfxClips((prev) => [
        ...prev,
        {
          id: clipId,
          asset,
          startSeconds: defaultStart,
          volume: 0.8,
        },
      ]);
    } catch (err) {
      setSfxError(
        err instanceof Error ? err.message : 'Gagal memuat file efek suara (SFX).',
      );
    } finally {
      setIsDecodingSfx(false);
    }
  };

  const handleUpdateNarratorMix = (patch: {
    offsetSeconds?: number;
    volume?: number;
    muted?: boolean;
  }) => {
    if (patch.offsetSeconds !== undefined) {
      setNarratorOffsetSeconds(
        Number(clampSfxStartSeconds(patch.offsetSeconds, timeline.totalSeconds).toFixed(2)),
      );
    }
    if (patch.volume !== undefined) {
      setNarratorVolume(clampVolume(patch.volume));
    }
    if (patch.muted !== undefined) {
      setNarratorMuted(patch.muted);
    }
  };

  const handleUpdateSfxClip = (
    id: string,
    patch: Partial<Pick<SfxAudioClip, 'startSeconds' | 'volume' | 'muted'>>,
  ) => {
    setSfxClips((prev) =>
      prev.map((clip) => {
        if (clip.id !== id) return clip;
        const nextStart =
          patch.startSeconds !== undefined
            ? Number(clampSfxStartSeconds(patch.startSeconds, timeline.totalSeconds).toFixed(2))
            : clip.startSeconds;
        const nextVolume =
          patch.volume !== undefined ? clampVolume(patch.volume) : clip.volume;
        const nextMuted = patch.muted !== undefined ? patch.muted : Boolean(clip.muted);
        const sfxEl = sfxAudioRefs.current[id];
        if (sfxEl) {
          sfxEl.volume = nextVolume;
          sfxEl.muted = nextMuted;
        }
        return { ...clip, startSeconds: nextStart, volume: nextVolume, muted: nextMuted };
      }),
    );
  };

  const handleDuplicateSfxClip = (id: string) => {
    if (isRendering) return;
    setSfxClips((prev) => {
      const source = prev.find((c) => c.id === id);
      if (!source) return prev;
      const newId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sfx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const clonedStart = Number(
        clampSfxStartSeconds(
          source.startSeconds + Math.min(1, source.asset.durationSeconds),
          timeline.totalSeconds,
        ).toFixed(2),
      );
      const clone: SfxAudioClip = {
        id: newId,
        asset: { ...source.asset },
        startSeconds: clonedStart,
        volume: source.volume,
        muted: source.muted,
      };
      return [...prev, clone];
    });
  };

  const handleRemoveSfxClip = (id: string) => {
    if (isRendering) return;
    stopPlayback();
    const sfxEl = sfxAudioRefs.current[id];
    if (sfxEl && !sfxEl.paused) {
      sfxEl.pause();
    }
    delete sfxAudioRefs.current[id];
    setSfxClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) {
        const stillUsed = prev.some((c) => c.id !== id && c.asset.url === target.asset.url);
        if (!stillUsed) {
          URL.revokeObjectURL(target.asset.url);
        }
      }
      return prev.filter((c) => c.id !== id);
    });
    setSfxError(null);
  };

  const handleApplyAudioArrangement = (match: StorySegmentMatch) => {
    if (!audioAsset || isRendering || !match.isMatched) return;
    stopPlayback();

    try {
      const nextBuffer = buildArrangedAudioBuffer(
        audioAsset.buffer,
        match.placements,
        match.totalDurationSeconds,
      );
      const wavBlob = encodeAudioBufferToWavBlob(nextBuffer);
      const nextUrl = URL.createObjectURL(wavBlob);

      if (arrangedUrlRef.current) {
        URL.revokeObjectURL(arrangedUrlRef.current);
      }
      arrangedUrlRef.current = nextUrl;
      setArrangedBuffer(nextBuffer);
      setArrangedUrl(nextUrl);

      const formattedJson = JSON.stringify(match.updatedStory, null, 2);
      setEditorText(formattedJson);
      applyStoryText(formattedJson, 'Susunan audio & durasi adegan');

      const cardNote =
        match.cardShotIndices.length > 0
          ? ` (${match.cardShotIndices.length} kartu intro/outro tetap diberi jeda hening)`
          : '';
      setArrangeNotice(
        `Berhasil dipasangkan ke ${match.targetShotIndices.length} adegan isi${cardNote}. Total durasi: ${match.totalDurationSeconds.toFixed(2)} dtk.`,
      );
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? `Gagal menyusun audio ke adegan: ${err.message}`
          : 'Gagal menyusun audio ke adegan.',
      );
    }
  };

  const handleResetAudioArrangement = () => {
    if (isRendering) return;
    stopPlayback();
    clearArrangedAudio();
  };

  const handleStartWebmRender = async () => {
    if (!activeEnginePkg || effectiveEngineStatus !== 'ready' || isRendering) return;
    const client = enginePkgClientRef.current;
    if (!client) return;

    stopPlayback();
    const abortController = new AbortController();
    renderAbortRef.current = abortController;
    setRenderState('rendering');
    setRenderError(null);
    setRenderProgress({
      frame: 0,
      totalFrames: timeline.totalFrames,
      percent: 0,
      elapsedMs: 0,
      etaSeconds: null,
    });

    try {
      const output = await exportEnginePackageToWebm({
        client,
        title: activeEnginePkg.name,
        width: activeEnginePkg.manifest.lebar,
        height: activeEnginePkg.manifest.tinggi,
        fps: activeEnginePkg.manifest.fps,
        durationSeconds: enginePkgDuration,
        signal: abortController.signal,
        onFrameBitmap: (bitmap) =>
          drawBitmapToSkillCanvas(
            bitmap,
            activeEnginePkg.manifest.lebar,
            activeEnginePkg.manifest.tinggi,
          ),
        onProgress: (p) => setRenderProgress(p),
      });
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = output.url;
      setRenderResult({
        ...output,
        usedAacFallback: false,
      });
      setRenderState('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRenderState('cancelled');
      } else {
        setRenderError(err instanceof Error ? err.message : 'Gagal mengekspor WebM.');
        setRenderState('error');
      }
    } finally {
      renderAbortRef.current = null;
    }
  };

  const handleStartRender = async () => {
    if (effectiveEngineStatus !== 'ready' || isRendering || !hasStoryRef.current) return;

    // Dedicated path for v1 ES-module engine packages (WebCodecs H.264 + AAC + mp4-muxer)
    if (activeEnginePkg) {
      const client = enginePkgClientRef.current;
      if (!client) return;

      stopPlayback();
      const abortController = new AbortController();
      renderAbortRef.current = abortController;
      setRenderState('rendering');
      setRenderError(null);
      setRenderProgress({
        frame: 0,
        totalFrames: timeline.totalFrames,
        percent: 0,
        elapsedMs: 0,
        etaSeconds: null,
      });

      try {
        const mixedAudioBuffer = buildMixedAudioBuffer(
          effectiveAudioBufferRef.current,
          sfxClipsRef.current,
          enginePkgDuration,
          48_000,
          {
            offsetSeconds: narratorOffsetRef.current,
            volume: narratorVolumeRef.current,
            muted: narratorMutedRef.current,
          },
        );
        const output = await exportEnginePackageToMp4({
          client,
          title: activeEnginePkg.name,
          width: activeEnginePkg.manifest.lebar,
          height: activeEnginePkg.manifest.tinggi,
          fps: activeEnginePkg.manifest.fps,
          durationSeconds: enginePkgDuration,
          audioBuffer: mixedAudioBuffer,
          signal: abortController.signal,
          onFrameBitmap: (bitmap) =>
            drawBitmapToSkillCanvas(
              bitmap,
              activeEnginePkg.manifest.lebar,
              activeEnginePkg.manifest.tinggi,
            ),
          onProgress: (p) => setRenderProgress(p),
        });
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = output.url;
        setRenderResult({
          ...output,
          usedAacFallback: false,
        });
        setRenderState('done');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setRenderState('cancelled');
        } else {
          setRenderError(err instanceof Error ? err.message : 'Gagal mengekspor MP4.');
          setRenderState('error');
        }
      } finally {
        renderAbortRef.current = null;
      }
      return;
    }

    const isSkill = Boolean(activeSkill);
    const is2d = isKartun2DActive;
    const engine = engineRef.current;
    const skillClient = skillClientRef.current;
    const canvas = (
      isSkill || is2d ? skillCanvasRef.current : document.getElementById('out')
    ) as HTMLCanvasElement | null;
    if (!canvas || (!isSkill && !is2d && !engine) || (isSkill && !skillClient)) return;

    stopPlayback();

    const previousFrame = frameRef.current;
    const storySnapshot = activeStoryRef.current;
    const kartunSnapshot = kartun2dStoryRef.current;
    const snapshotTimeline = is2d
      ? computeKartun2DTimeline(kartunSnapshot)
      : computeStoryTimeline(storySnapshot);
    const storyForMux: Story = is2d
      ? {
          ukuran: kartunSnapshot.ukuran,
          fps: kartunSnapshot.fps,
          judul: kartunSnapshot.judul,
          part: kartunSnapshot.part ?? null,
          shots: kartunSnapshot.shots.map((s) => ({
            angle: 'sejajar',
            durasi: s.durasi,
            teks: s.teks,
          })),
        }
      : storySnapshot;
    const narratorBuffer = effectiveAudioBufferRef.current;

    const abortController = new AbortController();
    renderAbortRef.current = abortController;

    setRenderState('rendering');
    setRenderError(null);
    setRenderProgress({
      frame: 0,
      totalFrames: snapshotTimeline.totalFrames,
      percent: 0,
      elapsedMs: 0,
      etaSeconds: null,
    });

    try {
      if (isSkill && skillClient) {
        await skillClient.init(
          storySnapshot,
          snapshotTimeline.width,
          snapshotTimeline.height,
        );
      } else if (is2d) {
        canvas.width = snapshotTimeline.width;
        canvas.height = snapshotTimeline.height;
      } else {
        lastInitSizeRef.current = [snapshotTimeline.width, snapshotTimeline.height];
      }

      const mixedAudioBuffer = buildMixedAudioBuffer(
        narratorBuffer,
        sfxClipsRef.current,
        snapshotTimeline.totalSeconds,
        48_000,
        {
          offsetSeconds: narratorOffsetRef.current,
          volume: narratorVolumeRef.current,
          muted: narratorMutedRef.current,
        },
      );

      const output = await renderStoryToMp4({
        canvas,
        engine: isSkill || is2d ? undefined : engine ?? undefined,
        story: storyForMux,
        audioBuffer: mixedAudioBuffer,
        signal: abortController.signal,
        renderFrameAsync:
          is2d
            ? async (_frameIdx, tSec) => {
                renderKartun2DFrame(canvas, kartunSnapshot, tSec);
              }
            : isSkill && skillClient
              ? async (_frameIdx, tSec) => {
                  const bitmap = await skillClient.renderAt(tSec);
                  drawBitmapToSkillCanvas(
                    bitmap,
                    snapshotTimeline.width,
                    snapshotTimeline.height,
                  );
                }
              : undefined,
        onProgress: (p) => setRenderProgress(p),
        onWakeLockChange: (active) => setWakeLockActive(active),
      });

      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
      resultUrlRef.current = output.url;
      setRenderResult(output);
      setRenderState('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRenderState('cancelled');
      } else {
        setRenderState('error');
        setRenderError(
          err instanceof Error
            ? `Render MP4 gagal: ${err.message}`
            : 'Terjadi kesalahan saat merender video MP4.',
        );
      }
    } finally {
      renderAbortRef.current = null;
      const restoreSize = computePreviewDimensions(
        snapshotTimeline.width,
        snapshotTimeline.height,
        previewQualityRef.current,
      );
      try {
        if (is2d) {
          canvas.width = restoreSize[0];
          canvas.height = restoreSize[1];
          renderKartun2DFrame(
            canvas,
            kartunSnapshot,
            previousFrame / Math.max(1, snapshotTimeline.fps),
          );
          frameRef.current = previousFrame;
          setCurrentFrame(previousFrame);
        } else if (isSkill && skillClient) {
          await skillClient.init(storySnapshot, restoreSize[0], restoreSize[1]);
          const bmp = await skillClient.renderAt(previousFrame / Math.max(1, snapshotTimeline.fps));
          drawBitmapToSkillCanvas(bmp, restoreSize[0], restoreSize[1]);
          frameRef.current = previousFrame;
          setCurrentFrame(previousFrame);
        } else if (engine) {
          if (didResolutionChange(lastInitSizeRef.current, restoreSize)) {
            engine.init?.(restoreSize[0], restoreSize[1]);
            lastInitSizeRef.current = restoreSize;
          }
          engine.setStory?.(storySnapshot);
          engine.renderFrame?.(previousFrame);
          frameRef.current = previousFrame;
          setCurrentFrame(previousFrame);
        }
      } catch {
        // leave engine error handling to next interaction
      }
    }
  };

  const handleCancelRender = () => {
    renderAbortRef.current?.abort();
  };

  const handleUploadFile = async (file: File) => {
    if (isRendering) return;
    try {
      const content = await file.text();
      setUploadedFileName(file.name);
      setEditorText(content);
      setApplyNotice(null);
      applyStoryText(content, file.name);
    } catch {
      setValidationError({
        message: 'Gagal membaca file yang dipilih. Pastikan file berformat teks JSON UTF-8.',
        location: file.name,
      });
    }
  };

  const clearPreviewCanvases = useCallback(() => {
    const skillCanvas = skillCanvasRef.current;
    if (skillCanvas) {
      skillCanvas.getContext('2d')?.clearRect(0, 0, skillCanvas.width, skillCanvas.height);
    }
    const outCanvas = document.getElementById('out') as HTMLCanvasElement | null;
    const gl =
      (outCanvas?.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (outCanvas?.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      gl.clearColor(0.043, 0.051, 0.059, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }, []);

  const handleClearCanvas = useCallback(() => {
    if (isRendering) return;
    stopPlayback();
    clearPreviewCanvases();
    hasStoryRef.current = false;
    setHasStory(false);
    setUploadedFileName(null);
    setEditorText('');
    setAppliedText('');
    setValidationError(null);
    frameRef.current = 0;
    setCurrentFrame(0);
    notifyFrameSubscribers(0);
    setRenderResult(null);
    setRenderState('idle');
    setRenderError(null);
    setApplyNotice('Kanvas dibersihkan.');
  }, [clearPreviewCanvases, isRendering, notifyFrameSubscribers, stopPlayback]);

  const handleSelectBuiltinEngine = useCallback(
    (nextEngineId: BuiltinEngineId) => {
      if (isRendering) return;
      if (
        nextEngineId === builtinEngineId &&
        selectedSkillId === null &&
        selectedEnginePackageId === null
      ) {
        return;
      }
      stopPlayback();
      clearPreviewCanvases();
      hasStoryRef.current = false;
      setHasStory(false);
      setSkillRuntimeError(null);
      setGenerateSuccess(null);
      setGenerateError(null);
      setFallbackNote(null);
      setPreVisualReviewJson(null);
      setVisualReviewChanges([]);
      setVisualReviewSummary(null);
      setVisualReviewSkippedReason(null);
      setSelectedEnginePackageId(null);
      setSelectedSkillId(null);
      setBuiltinEngineId(nextEngineId);
      setRenderResult(null);
      setRenderState('idle');
      setRenderError(null);
      setUploadedFileName(null);
      setEditorText('');
      setAppliedText('');
      setValidationError(null);
      frameRef.current = 0;
      setCurrentFrame(0);
      notifyFrameSubscribers(0);

      setApplyNotice(
        nextEngineId === 'kartun2d'
          ? 'Kanvas kosong — Mesin Kartun 2D siap digunakan.'
          : 'Kanvas kosong — Mesin Bawaan (WebGL2) siap digunakan.',
      );
    },
    [
      builtinEngineId,
      clearPreviewCanvases,
      isRendering,
      notifyFrameSubscribers,
      selectedEnginePackageId,
      selectedSkillId,
      stopPlayback,
    ],
  );

  const handleSelectSkill = useCallback(
    (nextSkillId: string | null) => {
      if (isRendering) return;
      if (nextSkillId === selectedSkillId && selectedEnginePackageId === null) return;
      if (nextSkillId === null) {
        handleSelectBuiltinEngine('webgl2');
        return;
      }
      stopPlayback();
      setSkillRuntimeError(null);
      setGenerateSuccess(null);
      setGenerateError(null);
      setFallbackNote(null);
      setPreVisualReviewJson(null);
      setVisualReviewChanges([]);
      setVisualReviewSummary(null);
      setVisualReviewSkippedReason(null);
      setSelectedEnginePackageId(null);
      setSelectedSkillId(nextSkillId);
    },
    [handleSelectBuiltinEngine, isRendering, selectedEnginePackageId, selectedSkillId, stopPlayback],
  );

  const handleSaveSkill = async (skill: SkillPackage) => {
    await saveStoredSkill(skill);
    const updated = await listStoredSkills();
    setSkills(updated);
    handleSelectSkill(skill.id);
  };

  const handleDeleteSkill = async (skillId: string) => {
    await deleteStoredSkill(skillId);
    const updated = await listStoredSkills();
    setSkills(updated);
    if (selectedSkillId === skillId) {
      handleSelectSkill(null);
    }
  };

  const handleSelectEnginePackage = useCallback(
    (packageId: string | null) => {
      if (isRendering) return;
      if (packageId === null) {
        handleSelectSkill(null);
        return;
      }
      if (packageId === selectedEnginePackageId && selectedSkillId === null) return;
      stopPlayback();
      setSkillRuntimeError(null);
      setRenderResult(null);
      setRenderState('idle');
      setRenderError(null);
      setSelectedSkillId(null);
      setSelectedEnginePackageId(packageId);
    },
    [handleSelectSkill, isRendering, selectedEnginePackageId, selectedSkillId, stopPlayback],
  );

  const handleSaveEnginePackage = async (pkg: EnginePackageV1) => {
    await saveStoredEnginePackage(pkg);
    const updated = await listStoredEnginePackages();
    setEnginePackages(updated);
    handleSelectEnginePackage(pkg.id);
  };

  const handleDeleteEnginePackage = async (packageId: string) => {
    await deleteStoredEnginePackage(packageId);
    const updated = await listStoredEnginePackages();
    setEnginePackages(updated);
    if (selectedEnginePackageId === packageId) {
      handleSelectSkill(null);
    }
  };

  const handleTogglePlay = () => {
    if (effectiveEngineStatus !== 'ready' || isRendering || !hasStoryRef.current) return;
    setIsPlaying((prev) => !prev);
  };

  const handleStepFrame = (delta: number) => {
    if (effectiveEngineStatus !== 'ready' || isRendering) return;
    stopPlayback();
    const next = Math.max(0, Math.min(frameRef.current + delta, Math.max(0, timeline.totalFrames - 1)));
    drawFrame(next);
    seekAudioToFrame(next);
  };

  const handleScrubFrame = useCallback(
    (frame: number, options?: { silentReact?: boolean }) => {
      if (effectiveEngineStatus !== 'ready' || isRendering) return;
      stopPlayback();
      pendingScrubFrameRef.current = frame;
      if (scrubRafRef.current !== null) return;
      scrubRafRef.current = window.requestAnimationFrame(() => {
        scrubRafRef.current = null;
        const target = pendingScrubFrameRef.current;
        if (target !== null) {
          drawFrame(target, options);
          seekAudioToFrame(target);
        }
      });
    },
    [drawFrame, effectiveEngineStatus, isRendering, seekAudioToFrame, stopPlayback],
  );

  const handleCommitCurrentFrame = useCallback(() => {
    setCurrentFrame(frameRef.current);
  }, []);

  const handleSelectShot = (shotIndex: number) => {
    if (effectiveEngineStatus !== 'ready' || isRendering) return;
    stopPlayback();
    const targetFrame = isKartun2DActive
      ? getSafeKartun2DPreviewFrame(kartun2dStoryRef.current, timeline, shotIndex)
      : activeEnginePkg || activeSkill
        ? Math.round((timeline.starts[shotIndex] ?? 0) * timeline.fps)
        : getSafeShotPreviewFrame(activeStory, timeline, shotIndex);
    drawFrame(targetFrame);
    seekAudioToFrame(targetFrame);
  };

  const handleSaveSettings = (
    nextProvider: AiProviderId,
    nextModel: string,
    nextUserKeys: UserApiKeyMap,
    nextCustomModels: CustomModelsMap,
  ) => {
    saveProvider(nextProvider);
    saveModel(nextModel);
    saveUserApiKeys(nextUserKeys);
    saveCustomModels(nextCustomModels);
    setSelectedProvider(nextProvider);
    setSelectedModel(nextModel);
    setUserApiKeys(nextUserKeys);
    setCustomModels(nextCustomModels);
    if (generateErrorShowSettings) {
      setGenerateError(null);
      setGenerateErrorShowSettings(false);
    }
  };

  const handleCancelGenerate = () => {
    generateAbortRef.current?.abort();
  };

  const handleRevertVisualFixes = () => {
    if (!preVisualReviewJson || isRendering) return;
    setEditorText(preVisualReviewJson);
    setValidationError(null);
    applyStoryText(preVisualReviewJson, 'JSON sebelum perbaikan visual');
    setPreVisualReviewJson(null);
    setVisualReviewChanges([]);
    setGenerateSuccess(null);
    setVisualReviewSummary('Perbaikan visual dibatalkan. Kembali ke JSON hasil validasi awal.');
    setVisualReviewSkippedReason(null);
  };

  const handleGenerateFromScript = async () => {
    if (isRendering || isGenerating) return;

    setGenerateError(null);
    setGenerateErrorShowSettings(false);
    setGenerateSuccess(null);
    setFallbackNote(null);
    setPreVisualReviewJson(null);
    setVisualReviewRounds(0);
    setVisualReviewSummary(null);
    setVisualReviewChanges([]);
    setVisualReviewSkippedReason(null);

    if (!scriptText.trim()) {
      setGenerateError('Kotak Naskah masih kosong. Tulis alur cerita terlebih dahulu.');
      return;
    }

    const controller = new AbortController();
    generateAbortRef.current = controller;
    setIsGenerating(true);
    setGenerateProgress({
      attempt: 0,
      maxRepairs: MAX_REPAIR_ATTEMPTS,
      phase: 'planning',
    });

    const captureFrames = async (storyToInspect: Story) => {
      const engine = engineRef.current;
      const canvas = document.getElementById('out') as HTMLCanvasElement | null;
      if (!engine || !canvas || engineStatus !== 'ready') {
        throw new Error('Pratinjau WebGL2 belum siap.');
      }
      stopPlayback();
      const prevStory = activeStoryRef.current;
      const prevFrame = frameRef.current;
      return captureShotMiddleFrames({
        engine,
        canvas,
        story: storyToInspect,
        restoreStory: prevStory,
        restoreFrame: prevFrame,
        maxWidth: 360,
        quality: 0.72,
      });
    };

    try {
      if (activeSkill) {
        setGenerateProgress({
          attempt: 0,
          maxRepairs: MAX_REPAIR_ATTEMPTS,
          phase: 'generating',
        });
        const skillRes = await runSkillStoryPipeline({
          script: scriptText,
          skill: {
            name: activeSkill.name,
            skillMd: activeSkill.skillMd,
            sampleJson: activeSkill.sampleJson,
          },
          provider: selectedProvider,
          model: selectedModel,
          userApiKeys,
          maxRepairs: MAX_REPAIR_ATTEMPTS,
          signal: controller.signal,
          onProgress: (prog) => setGenerateProgress(prog),
        });
        if (skillRes.ok) {
          setUploadedFileName(null);
          setEditorText(skillRes.jsonText);
          setValidationError(null);
          applyStoryText(skillRes.jsonText, `Hasil ${activeSkill.name}`);
          setFallbackNote(skillRes.fallbackNote ?? null);
          setGenerateSuccess(
            `JSON untuk skill "${activeSkill.name}" selesai dibuat${skillRes.repairCount > 0 ? ` (${skillRes.repairCount}x perbaikan)` : ''}.`,
          );
          void runVoScriptGeneration(scriptText, { storyJson: skillRes.jsonText });
        } else if (skillRes.reason === 'validation') {
          if (skillRes.lastJsonText) {
            setEditorText(skillRes.lastJsonText);
            setValidationError(skillRes.error);
          }
          setGenerateError(
            `JSON skill masih belum valid (${skillRes.error.location}): ${skillRes.error.message}`,
          );
        } else {
          setGenerateError(skillRes.message);
          setGenerateErrorShowSettings(/404|model|503|429|API key/i.test(skillRes.message));
        }
        return;
      }

      if (isKartun2DActive) {
        const k2dRes = await runKartun2DPipeline({
          script: scriptText,
          provider: selectedProvider,
          model: selectedModel,
          userApiKeys,
          maxRepairs: MAX_REPAIR_ATTEMPTS,
          maxReviewRounds: MAX_REVIEW_ROUNDS,
          signal: controller.signal,
          onProgress: (prog) => setGenerateProgress(prog),
          captureFrames: (s) => captureKartun2DShotFrames(s, { maxWidth: 360, quality: 0.72 }),
        });
        if (k2dRes.ok) {
          setUploadedFileName(null);
          setEditorText(k2dRes.jsonText);
          setValidationError(null);
          const appliedLabel = k2dRes.providerLabel
            ? `Kartun 2D · ${k2dRes.providerLabel}`
            : 'Kartun 2D';
          applyStoryText(k2dRes.jsonText, appliedLabel);
          setFallbackNote(k2dRes.fallbackNote ?? null);
          setPreVisualReviewJson(k2dRes.preVisualReviewJson ?? null);
          setVisualReviewRounds(k2dRes.visualReviewRounds ?? 0);
          setVisualReviewSummary(k2dRes.visualReviewSummary ?? null);
          setVisualReviewChanges(k2dRes.visualReviewChanges ?? []);
          setVisualReviewSkippedReason(k2dRes.visualReviewSkippedReason ?? null);
          const repairNote =
            k2dRes.repairCount > 0 ? ` (${k2dRes.repairCount}x perbaikan JSON)` : '';
          const visualNote =
            (k2dRes.visualReviewChanges?.length ?? 0) > 0
              ? ` · ${k2dRes.visualReviewChanges!.length} perbaikan visual diterapkan`
              : '';
          setGenerateSuccess(
            `Cerita Kartun 2D selesai dibuat${repairNote}${visualNote}. Periksa pratinjau atau lanjut render MP4.`,
          );
          void runVoScriptGeneration(scriptText, { storyJson: k2dRes.jsonText });
        } else if (k2dRes.reason === 'validation') {
          if (k2dRes.lastJsonText) {
            setUploadedFileName(null);
            setEditorText(k2dRes.lastJsonText);
            setValidationError(k2dRes.error);
            setApplyNotice(null);
          }
          setGenerateError(
            `JSON Kartun 2D belum valid (${k2dRes.error.location}): ${k2dRes.error.message}`,
          );
        } else {
          setGenerateError(k2dRes.message);
          setGenerateErrorShowSettings(/404|413|402|model|503|429|token|kredit|API key/i.test(k2dRes.message));
        }
        return;
      }

      const effectiveScript = activePromptSkill
        ? `${scriptText}\n\n[Panduan Skill Claude: ${activePromptSkill.name}]\n${activePromptSkill.skillMd.slice(0, 8000)}`
        : scriptText;

      const result = await runFullStoryPipeline({
        script: effectiveScript,
        provider: selectedProvider,
        model: selectedModel,
        userApiKeys,
        maxRepairs: MAX_REPAIR_ATTEMPTS,
        maxReviewRounds: MAX_REVIEW_ROUNDS,
        signal: controller.signal,
        onProgress: (prog) => setGenerateProgress(prog),
        captureFrames: engineStatus === 'ready' ? captureFrames : undefined,
      });

      if (result.ok) {
        setUploadedFileName(null);
        setEditorText(result.jsonText);
        setValidationError(null);
        const appliedLabel = result.providerLabel ? `Hasil ${result.providerLabel}` : 'Hasil AI';
        applyStoryText(result.jsonText, appliedLabel);

        setFallbackNote(result.fallbackNote ?? null);
        setPreVisualReviewJson(result.preVisualReviewJson ?? null);
        setVisualReviewRounds(result.visualReviewRounds ?? 0);
        setVisualReviewSummary(result.visualReviewSummary ?? null);
        setVisualReviewChanges(result.visualReviewChanges ?? []);
        setVisualReviewSkippedReason(
          engineStatus !== 'ready'
            ? 'Pemeriksaan gambar dilewati karena pratinjau WebGL2 belum siap.'
            : (result.visualReviewSkippedReason ?? null),
        );

        const repairNote =
          result.repairCount > 0
            ? ` (${result.repairCount}x perbaikan JSON)`
            : '';
        const visualNote =
          (result.visualReviewChanges?.length ?? 0) > 0
            ? ` · ${result.visualReviewChanges!.length} perbaikan visual diterapkan`
            : '';
        setGenerateSuccess(
          `JSON cerita valid selesai dibuat${repairNote}${visualNote}. Periksa atau edit di Editor JSON sebelum render.`,
        );
        void runVoScriptGeneration(scriptText, { storyJson: result.jsonText });
      } else if (result.reason === 'validation') {
        if (result.lastJsonText) {
          setUploadedFileName(null);
          setEditorText(result.lastJsonText);
          setValidationError(result.error);
          setApplyNotice(null);
        }
        setGenerateError(
          `JSON masih belum valid setelah ${result.repairCount} kali percobaan perbaikan (${result.error.location}): ${result.error.message} Hasil terakhir ditampilkan di Editor JSON agar bisa Anda perbaiki manual.`,
        );
      } else if (result.reason === 'aborted') {
        setGenerateError(result.message);
      } else {
        setGenerateError(result.message);
        setGenerateErrorShowSettings(/404|413|402|model|503|429|token|kredit|API key/i.test(result.message));
      }
    } finally {
      generateAbortRef.current = null;
      setIsGenerating(false);
      setGenerateProgress(null);
    }
  };

  // ---------- ElevenLabs v4 VO Script generator ----------

  const runVoScriptGeneration = useCallback(
    async (
      sourceScript: string,
      opts?: { studyJson?: string; storyJson?: string; silent?: boolean },
    ) => {
      const trimmed = sourceScript.trim();
      if (!trimmed) {
        if (!opts?.silent) {
          setVoError('Kotak Naskah utama masih kosong. Tulis atau tempel naskah terlebih dahulu.');
        }
        return;
      }

      voAbortRef.current?.abort();
      const controller = new AbortController();
      voAbortRef.current = controller;

      setVoIsGenerating(true);
      setVoError(null);
      setVoErrorShowSettings(false);
      if (!opts?.silent) setVoSuccess(null);
      setVoFallbackNote(null);

      try {
        const res = await generateVoScript({
          script: trimmed,
          studyJson: opts?.studyJson,
          storyJson: opts?.storyJson,
          voiceStyle: voStyle,
          voMode,
          provider: selectedProvider,
          model: selectedModel,
          userApiKeys,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (!res.ok) {
          if (res.reason !== 'aborted' && !opts?.silent) {
            setVoError(res.message);
            setVoErrorShowSettings(/404|413|402|model|503|429|token|kredit|API key/i.test(res.message));
          }
          return;
        }

        setVoScriptText(res.data.scriptVo);
        setVoVoiceSuggestion(res.data.gayaSuara);
        setVoSegments(res.data.segmen);
        setVoFallbackNote(res.fallbackNote ?? null);
        setVoSuccess(
          opts?.silent
            ? 'Script VO ElevenLabs v4 diperbarui otomatis mengikuti revisi terbaru.'
            : `Script VO ElevenLabs v4 selesai dibuat (${res.data.wordCount} kata, ~${res.data.estimatedSeconds.toFixed(1)} dtk).`,
        );
      } finally {
        if (voAbortRef.current === controller) {
          voAbortRef.current = null;
          setVoIsGenerating(false);
        }
      }
    },
    [selectedModel, selectedProvider, userApiKeys, voMode, voStyle],
  );

  // ---------- Mode Otomatis handlers ----------

  const handleChangeAutoReuseSkillId = (nextId: string) => {
    setAutoReuseSkillId(nextId);
    if (!autoRunning) {
      setAutoSteps(createInitialAutoSteps(Boolean(nextId)));
    }
  };

  const handleCancelAuto = () => {
    autoAbortRef.current?.abort();
  };

  const handleRunAutoMode = async () => {
    if (isRendering || autoRunning || autoRevising) return;

    setAutoError(null);
    setAutoErrorShowSettings(false);
    setAutoSuccess(null);
    setAutoFallbackNote(null);
    setAutoReviewRounds(0);
    setAutoReviewSummary(null);
    setAutoReviewChanges([]);
    setAutoReviewSkippedReason(null);
    setAutoRevisionSummary(null);
    setAutoPreRevisionSnapshot(null);

    if (!autoScriptText.trim()) {
      setAutoError('Kotak Naskah masih kosong. Tempel naskah cerita terlebih dahulu.');
      return;
    }

    const reuseSkill = autoReuseSkillId
      ? (autoSkill && autoSkill.id === autoReuseSkillId
          ? autoSkill
          : skills.find((s) => s.id === autoReuseSkillId) ?? null)
      : null;

    const controller = new AbortController();
    autoAbortRef.current = controller;
    setAutoRunning(true);
    setAutoSteps(createInitialAutoSteps(Boolean(reuseSkill)));
    setAutoStatusMessage('Menyiapkan proses mode Otomatis...');

    try {
      const result = await runAutoModePipeline({
        script: autoScriptText,
        reuseSkill,
        provider: selectedProvider,
        model: selectedModel,
        userApiKeys,
        maxReviewRounds: MAX_AUTO_REVIEW_ROUNDS,
        signal: controller.signal,
        onProgress: (prog) => {
          setAutoSteps(prog.steps);
          setAutoStatusMessage(prog.message);
        },
        captureFrames: ({ engineJs, story, signal }) =>
          captureSkillShotFramesInSandbox({
            engineJs,
            story,
            width: 360,
            height: 640,
            maxWidth: 360,
            quality: 0.72,
            maxShots: 12,
            signal,
          }),
      });

      if (!result.ok) {
        setAutoError(result.message);
        setAutoErrorShowSettings(/404|413|402|model|503|429|token|kredit|API key/i.test(result.message));
        return;
      }

      setAutoStudy(result.study);
      setAutoStudyJson(result.studyJson);
      setAutoSkill(result.skill);
      setAutoStoryJson(result.storyJson);
      setAutoReviewRounds(result.reviewRounds);
      setAutoReviewSummary(result.reviewSummary);
      setAutoReviewChanges(result.reviewChanges);
      setAutoReviewSkippedReason(result.reviewSkippedReason);
      setAutoFallbackNote(result.fallbackNote);

      // Load generated story JSON directly into the isolated sandbox iframe
      skillStoryOverrideRef.current = result.storyJson;
      setSelectedSkillId(result.skill.id);
      setAutoSkillRev((r) => r + 1);

      const reuseLabel = result.reusedExistingSkill
        ? `memakai ulang skill "${result.skill.name}"`
        : `skill baru "${result.skill.name}"`;
      setAutoSuccess(
        `Video siap dipratinjau (${result.story.shots.length} adegan, ${reuseLabel}). Anda bisa revisi, simpan skill, atau render MP4.`,
      );

      // Automatically generate ElevenLabs v4 VO script following the main script (non-blocking)
      void runVoScriptGeneration(autoScriptText, {
        studyJson: result.studyJson,
        storyJson: result.storyJson,
      });
    } finally {
      autoAbortRef.current = null;
      setAutoRunning(false);
      setAutoStatusMessage(null);
    }
  };

  const handleSubmitAutoRevision = async () => {
    if (!autoSkill || !autoStoryJson || autoRevising || autoRunning || isRendering) return;
    if (!autoRevisionText.trim()) {
      setAutoError('Tuliskan permintaan revisi dengan kalimat biasa terlebih dahulu.');
      return;
    }

    setAutoError(null);
    setAutoErrorShowSettings(false);
    setAutoRevisionSummary(null);
    setAutoRevising(true);

    const snapshot = { storyJson: autoStoryJson, skill: autoSkill };

    try {
      const res = await runAutoRevision({
        instruction: autoRevisionText,
        script: autoScriptText,
        studyJson: autoStudyJson,
        skill: autoSkill,
        currentStoryJson: autoStoryJson,
        provider: selectedProvider,
        model: selectedModel,
        userApiKeys,
      });

      if (!res.ok) {
        setAutoError(res.message);
        setAutoErrorShowSettings(/404|model|503|429|API key/i.test(res.message));
        return;
      }

      const updatedSkill: SkillPackage = res.engineUpdated
        ? {
            ...autoSkill,
            engineJs: res.engineJs,
            sizeBytes: new TextEncoder().encode(
              autoSkill.skillMd + res.engineJs + autoSkill.sampleJson,
            ).byteLength,
          }
        : autoSkill;

      setAutoPreRevisionSnapshot(snapshot);
      setAutoSkill(updatedSkill);
      setAutoStoryJson(res.storyJson);
      setAutoRevisionText('');
      setAutoRevisionSummary(
        `${res.summary}${res.engineUpdated ? ' (kode gambar diperbarui)' : ''}`,
      );
      if (res.fallbackNote) setAutoFallbackNote(res.fallbackNote);

      skillStoryOverrideRef.current = res.storyJson;
      setSelectedSkillId(updatedSkill.id);
      setAutoSkillRev((r) => r + 1);

      // Keep ElevenLabs v4 VO script synced silently after revisions if already generated
      if (voScriptText.trim()) {
        void runVoScriptGeneration(autoScriptText, {
          studyJson: autoStudyJson,
          storyJson: res.storyJson,
          silent: true,
        });
      }
    } finally {
      setAutoRevising(false);
    }
  };

  const handleUndoAutoRevision = () => {
    if (!autoPreRevisionSnapshot || autoRevising || autoRunning || isRendering) return;
    const prev = autoPreRevisionSnapshot;
    setAutoSkill(prev.skill);
    setAutoStoryJson(prev.storyJson);
    setAutoPreRevisionSnapshot(null);
    setAutoRevisionSummary('Revisi dibatalkan. Kembali ke versi sebelumnya.');
    skillStoryOverrideRef.current = prev.storyJson;
    setSelectedSkillId(prev.skill.id);
    setAutoSkillRev((r) => r + 1);
  };

  const handleSaveAutoSkill = async () => {
    if (!autoSkill) return;
    try {
      await saveStoredSkill(autoSkill);
      const updated = await listStoredSkills();
      setSkills(updated);
      setAutoSuccess(`Skill "${autoSkill.name}" berhasil disimpan dan bisa dipakai ulang untuk Bagian 2.`);
    } catch (err) {
      setAutoError(
        err instanceof Error
          ? `Gagal menyimpan skill: ${err.message}`
          : 'Gagal menyimpan skill ke IndexedDB.',
      );
    }
  };

  const handleDownloadAutoSkillZip = async () => {
    if (!autoSkill) return;
    try {
      const blob = await exportSkillToZipBlob(autoSkill);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = autoSkill.fileName.endsWith('.zip')
        ? autoSkill.fileName
        : `${autoSkill.fileName}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setAutoError(
        err instanceof Error
          ? `Gagal membuat file .zip: ${err.message}`
          : 'Gagal mengunduh file .zip skill.',
      );
    }
  };

  const handleStartAutoPart2 = () => {
    if (!autoSkill) return;
    setAutoReuseSkillId(autoSkill.id);
    setAutoScriptText('');
    setAutoError(null);
    setAutoSuccess(
      `Siap untuk Bagian 2! Tempel naskah baru — skill "${autoSkill.name}" akan dipakai ulang agar tokoh & tempat konsisten.`,
    );
    setAutoSteps(createInitialAutoSteps(true));
    const el = document.getElementById('auto-naskah-input');
    el?.focus();
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleAutoRenderMp4 = () => {
    if (uiMode === 'mobile') {
      setMobileTab('pratinjau');
      window.setTimeout(() => {
        document.getElementById('render')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        void handleStartRender();
      }, 100);
      return;
    }
    const renderSection = document.getElementById('render');
    renderSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    void handleStartRender();
  };

  // ---------- Fitur 1: Pemilih Mode handlers ----------

  const handleSelectUiMode = (mode: StudioUiMode) => {
    saveUiMode(mode);
    setUiMode(mode);
    setMobileTab('pratinjau');
  };

  const handleToggleUiMode = () => {
    const next: StudioUiMode = uiMode === 'mobile' ? 'desktop' : 'mobile';
    saveUiMode(next);
    setUiMode(next);
  };

  // ---------- Fitur 2: Proyek (IndexedDB + backup) handlers ----------

  const persistProjectChange = useCallback(
    async (updated: StudioProject, notice?: string) => {
      setProjectError(null);
      setProjectSaveStatus('saving');
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        const nextList = exists
          ? prev.map((p) => (p.id === updated.id ? updated : p))
          : [updated, ...prev];
        return nextList.sort((a, b) => b.updatedAt - a.updatedAt);
      });
      try {
        await saveStoredProject(updated);
        setProjectSaveStatus('saved');
        if (notice) setProjectNotice(notice);
      } catch (err) {
        setProjectSaveStatus('error');
        setProjectError(
          err instanceof Error ? `Gagal menyimpan proyek: ${err.message}` : 'Gagal menyimpan proyek.',
        );
      }
    },
    [],
  );

  const loadProjectPartIntoEditors = useCallback(
    (proj: StudioProject, targetPartId?: string) => {
      const targetPart =
        (targetPartId && proj.parts.find((p) => p.id === targetPartId)) || getActivePart(proj);
      const nextEngine: BuiltinEngineId = proj.builtinEngineId === 'kartun2d' ? 'kartun2d' : 'webgl2';
      setBuiltinEngineId(nextEngine);
      skipNextAutosaveRef.current = true;
      setAutoScriptText(targetPart.script);
      setScriptText(targetPart.script);
      if (targetPart.storyJson.trim()) {
        setEditorText(targetPart.storyJson);
        setValidationError(null);
        if (nextEngine === 'kartun2d') {
          const parsed2d = parseAndValidateKartun2DStory(targetPart.storyJson);
          if (parsed2d.ok) {
            kartun2dStoryRef.current = parsed2d.story;
            setKartun2dStory(parsed2d.story);
            hasStoryRef.current = true;
            setHasStory(true);
            setAppliedText(targetPart.storyJson);
            const f = getSafeKartun2DPreviewFrame(parsed2d.story, parsed2d.timeline, 0);
            frameRef.current = f;
            setCurrentFrame(f);
            notifyFrameSubscribers(f);
          }
        } else if (effectiveEngineStatus === 'ready') {
          applyStoryText(targetPart.storyJson, `${proj.title} · ${targetPart.title}`);
        }
      } else {
        clearPreviewCanvases();
        hasStoryRef.current = false;
        setHasStory(false);
        setEditorText('');
        setAppliedText('');
        setValidationError(null);
        setUploadedFileName(null);
        frameRef.current = 0;
        setCurrentFrame(0);
        notifyFrameSubscribers(0);
      }
    },
    [applyStoryText, clearPreviewCanvases, effectiveEngineStatus, notifyFrameSubscribers],
  );

  const handleSelectProject = (projectId: string) => {
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    setProjectNotice(null);
    setProjectError(null);
    setActiveProjectId(proj.id);
    saveActiveProjectId(proj.id);
    loadProjectPartIntoEditors(proj);
  };

  const handleCreateProject = (title: string, idea: string) => {
    const created = createNewProject({
      title,
      idea,
      initialScript: '',
      initialStoryJson: '',
    });
    setActiveProjectId(created.id);
    saveActiveProjectId(created.id);
    loadProjectPartIntoEditors(created);
    void persistProjectChange(created, `Proyek "${created.title}" dibuat.`);
  };

  const handleRenameProject = (projectId: string, nextTitle: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const updated = renameProject(target, nextTitle);
    void persistProjectChange(updated, `Nama diubah menjadi "${updated.title}".`);
  };

  const handleDuplicateProject = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const copy = duplicateProject(target);
    setActiveProjectId(copy.id);
    saveActiveProjectId(copy.id);
    loadProjectPartIntoEditors(copy);
    void persistProjectChange(copy, `Proyek diduplikat menjadi "${copy.title}".`);
  };

  const handleDeleteProject = (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    void deleteStoredProject(projectId).catch(() => {});

    if (activeProjectId === projectId) {
      if (remaining.length > 0) {
        const next = remaining[0];
        setActiveProjectId(next.id);
        saveActiveProjectId(next.id);
        loadProjectPartIntoEditors(next);
      } else {
        const starter = createNewProject({
          title: 'Proyek Baru',
          idea: '',
          initialStoryJson: '',
        });
        setProjects([starter]);
        setActiveProjectId(starter.id);
        saveActiveProjectId(starter.id);
        loadProjectPartIntoEditors(starter);
        void saveStoredProject(starter).catch(() => {});
      }
    }
    setProjectNotice(`Proyek "${target.title}" dihapus.`);
  };

  const handleUpdateProjectIdea = (idea: string) => {
    if (!activeProject) return;
    const updated: StudioProject = { ...activeProject, idea, updatedAt: Date.now() };
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
    }
    setProjectSaveStatus('saving');
    autosaveTimerRef.current = window.setTimeout(() => {
      autosaveTimerRef.current = null;
      void saveStoredProject(updated)
        .then(() => setProjectSaveStatus('saved'))
        .catch(() => setProjectSaveStatus('error'));
    }, 450);
  };

  const handleSelectPart = (partId: string) => {
    if (!activeProject) return;
    const updated: StudioProject = { ...activeProject, activePartId: partId };
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    loadProjectPartIntoEditors(updated, partId);
    void saveStoredProject(updated).catch(() => {});
  };

  const handleAddPart = () => {
    if (!activeProject) return;
    const updated = addPartToProject(activeProject, {
      script: '',
      storyJson: editorText,
    });
    loadProjectPartIntoEditors(updated, updated.activePartId);
    void persistProjectChange(updated, `Part ${updated.parts.length} ditambahkan.`);
  };

  const handleDeletePart = (partId: string) => {
    if (!activeProject || activeProject.parts.length <= 1) return;
    const updated = deletePartFromProject(activeProject, partId);
    loadProjectPartIntoEditors(updated, updated.activePartId);
    void persistProjectChange(updated, 'Part dihapus.');
  };

  const handleAttachActiveSkillToProject = async () => {
    if (!activeProject || !activeSkill) return;
    try {
      const zipBlob = await exportSkillToZipBlob(activeSkill);
      const bytes = new Uint8Array(await zipBlob.arrayBuffer());
      const zipBase64 = bytesToBase64(bytes);
      const updated: StudioProject = {
        ...activeProject,
        skill: {
          id: activeSkill.id,
          name: activeSkill.name,
          fileName: activeSkill.fileName.endsWith('.zip')
            ? activeSkill.fileName
            : `${activeSkill.fileName}.zip`,
          zipBase64,
          sizeBytes: bytes.byteLength,
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      };
      await persistProjectChange(updated, `Skill "${activeSkill.name}" disimpan ke proyek.`);
    } catch (err) {
      setProjectError(
        err instanceof Error ? `Gagal melampirkan skill: ${err.message}` : 'Gagal melampirkan skill.',
      );
    }
  };

  const handleUploadSkillZipForProject = async (file: File) => {
    if (!activeProject) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = await parseSkillZipBuffer(bytes, file.name);
      if (!parsed.ok) {
        setProjectError(parsed.message);
        return;
      }
      await handleSaveSkill(parsed.skill);
      const updated: StudioProject = {
        ...activeProject,
        skill: {
          id: parsed.skill.id,
          name: parsed.skill.name,
          fileName: parsed.skill.fileName,
          zipBase64: bytesToBase64(bytes),
          sizeBytes: bytes.byteLength,
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      };
      await persistProjectChange(updated, `Skill "${parsed.skill.name}" dilampirkan ke proyek.`);
    } catch (err) {
      setProjectError(
        err instanceof Error ? `Gagal membaca zip skill: ${err.message}` : 'Gagal membaca file zip.',
      );
    }
  };

  const handleClearProjectSkill = () => {
    if (!activeProject) return;
    const updated: StudioProject = { ...activeProject, skill: null, updatedAt: Date.now() };
    void persistProjectChange(updated, 'Skill dilepas dari proyek.');
  };

  const handleExportProjectBackup = () => {
    if (!activeProject) return;
    try {
      const currentPart = getActivePart(activeProject);
      const snapshot = updatePartInProject(activeProject, currentPart.id, {
        script: workspaceMode === 'auto' ? autoScriptText : scriptText,
        storyJson: editorText,
      });
      const json = serializeProjectBackup(snapshot);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sanitizeFileSlug(snapshot.title)}.studio-proyek.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setProjectNotice(`Cadangan "${snapshot.title}" berhasil diunduh.`);
    } catch (err) {
      setProjectError(
        err instanceof Error ? `Gagal ekspor proyek: ${err.message}` : 'Gagal mengekspor proyek.',
      );
    }
  };

  const handleImportProjectBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseProjectBackupJson(text, { assignNewIds: true });
      if (!parsed.ok) {
        setProjectError(parsed.message);
        return;
      }
      const imported = parsed.project;
      if (imported.skill?.zipBase64) {
        try {
          const zipBytes = base64ToBytes(imported.skill.zipBase64);
          const skillRes = await parseSkillZipBuffer(zipBytes, imported.skill.fileName);
          if (skillRes.ok) {
            await handleSaveSkill(skillRes.skill);
          }
        } catch {
          // keep project import even if optional embedded skill zip cannot be parsed
        }
      }
      setActiveProjectId(imported.id);
      saveActiveProjectId(imported.id);
      loadProjectPartIntoEditors(imported);
      await persistProjectChange(imported, `Proyek "${imported.title}" berhasil diimpor.`);
    } catch (err) {
      setProjectError(
        err instanceof Error ? `Gagal impor proyek: ${err.message}` : 'Gagal membaca file cadangan.',
      );
    }
  };

  // First-run full-screen Mode Selector
  if (uiMode === null) {
    return (
      <>
        <ModeSelectorScreen onSelectMode={handleSelectUiMode} />
        <DevNoticeModal isOpen={showDevNotice} onClose={() => setShowDevNotice(false)} />
      </>
    );
  }

  const isMobileMode = uiMode === 'mobile';

  const projectPanelElement = (
    <ProjectManagerPanel
      projects={projects}
      activeProject={activeProject}
      activeSkillName={
        selectedSkillObj?.name ??
        (isKartun2DActive ? 'Mesin Kartun 2D (Ilustrasi Cerita)' : null)
      }
      saveStatus={projectSaveStatus}
      noticeMessage={projectNotice}
      errorMessage={projectError}
      mobileMode={isMobileMode}
      disabled={isRendering || autoRunning}
      onSelectProject={handleSelectProject}
      onCreateProject={handleCreateProject}
      onRenameProject={handleRenameProject}
      onDuplicateProject={handleDuplicateProject}
      onDeleteProject={handleDeleteProject}
      onUpdateProjectIdea={handleUpdateProjectIdea}
      onSelectPart={handleSelectPart}
      onAddPart={handleAddPart}
      onDeletePart={handleDeletePart}
      onAttachActiveSkill={() => void handleAttachActiveSkillToProject()}
      onUploadSkillZipForProject={(f) => void handleUploadSkillZipForProject(f)}
      onClearProjectSkill={handleClearProjectSkill}
      onExportBackup={handleExportProjectBackup}
      onImportBackup={(f) => void handleImportProjectBackup(f)}
    />
  );

  const previewElement = (
    <EnginePreview
      status={effectiveEngineStatus}
      errorMessage={effectiveErrorMessage}
      currentFrame={currentFrame}
      shots={activeStory.shots}
      timeline={timeline}
      previewSize={previewSize}
      previewQuality={previewQuality}
      previewFpsCap={previewFpsCap}
      isRendering={isRendering}
      activeShot={activeShot}
      activeShotIndex={activeShotIndex}
      isPlaying={isPlaying}
      hasStory={hasStory}
      isSkillActive={Boolean(activeSkill || activeEnginePkg || isKartun2DActive)}
      skillName={
        activeEnginePkg?.name ??
        activeSkill?.name ??
        (isKartun2DActive ? 'Kartun 2D' : null)
      }
      skillCanvasRef={skillCanvasRef}
      sceneJumpItems={
        activeEnginePkg
          ? enginePkgScenes.map((s) => ({
              label: s.label,
              durationSeconds: s.durationSeconds,
            }))
          : isKartun2DActive
            ? kartun2dStory.shots.map((s, idx) => ({
                label: s.label || s.latar || `Adegan ${idx + 1}`,
                durationSeconds: s.durasi,
              }))
            : undefined
      }
      mobileFit={isMobileMode}
      hideQualityControls={!isMobileMode}
      hideSceneJumpControls={!isMobileMode}
      onTogglePlay={handleTogglePlay}
      onStepFrame={handleStepFrame}
      onScrubFrame={handleScrubFrame}
      onSelectShot={handleSelectShot}
      onSelectPreviewQuality={handleSelectPreviewQuality}
      onSelectPreviewFpsCap={setPreviewFpsCap}
      onRetry={() =>
        activeEnginePkg || activeSkill ? handleSelectSkill(null) : void bootstrapEngine()
      }
    />
  );

  const modeToggleHeadingElement = (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
      <div className="flex-1 space-y-1 min-w-0">
        <h1
          className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#f3f4f6]"
          style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
        >
          {activeProject
            ? `${activeProject.title}${activePart ? ` — ${activePart.title}` : ''}`
            : hasStory && activeStory.judul
              ? activeStory.judul
              : 'Studio Animasi 9:16'}
        </h1>
        <p className="text-sm text-[#9aa3ad] leading-relaxed">
          {workspaceMode === 'auto'
            ? 'Tempel naskah — AI membuat skill khusus, JSON, mengecek gambar di sandbox, hingga siap render MP4.'
            : 'Putar pratinjau bersama suara narator, edit cerita.json, lalu render langsung menjadi MP4 H.264 + AAC di browser.'}
        </p>
      </div>

      {/* Segmented mode switch (kept below header to preserve 3-zone top bar) */}
      <div
        role="tablist"
        aria-label="Mode kerja studio"
        className="self-start inline-flex items-center gap-1 p-1 rounded-lg bg-[#181b20] border border-[#262b31] shrink-0"
      >
        <button
          type="button"
          role="tab"
          data-testid="mode-tab-auto"
          aria-selected={workspaceMode === 'auto'}
          onClick={() => setWorkspaceMode('auto')}
          className={`${isMobileMode ? 'min-h-[44px]' : 'min-h-[36px]'} px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            workspaceMode === 'auto'
              ? 'bg-[#ffd23f] text-[#1c1408]'
              : 'text-[#cbd5e1] hover:text-[#f3f4f6]'
          }`}
        >
          Otomatis
        </button>
        <button
          type="button"
          role="tab"
          data-testid="mode-tab-manual"
          aria-selected={workspaceMode === 'manual'}
          onClick={() => setWorkspaceMode('manual')}
          className={`${isMobileMode ? 'min-h-[44px]' : 'min-h-[36px]'} px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            workspaceMode === 'manual'
              ? 'bg-[#ffd23f] text-[#1c1408]'
              : 'text-[#cbd5e1] hover:text-[#f3f4f6]'
          }`}
        >
          Manual
        </button>
      </div>
    </div>
  );

  const generatorSectionElement =
    workspaceMode === 'auto' ? (
      <AutoModePanel
        scriptText={autoScriptText}
        providerLabel={activeProviderLabel}
        modelLabel={activeModelLabel}
        usingBrowserKey={Boolean(userApiKeys[selectedProvider]?.trim())}
        savedSkills={skills}
        currentGeneratedSkill={autoSkill}
        reuseSkillId={autoReuseSkillId}
        isCurrentSkillSaved={isCurrentAutoSkillSaved}
        isRunning={autoRunning}
        isRevising={autoRevising}
        steps={autoSteps}
        statusMessage={autoStatusMessage}
        errorMessage={autoError}
        errorShowSettings={autoErrorShowSettings}
        successMessage={autoSuccess}
        fallbackNote={autoFallbackNote}
        studyResult={autoStudy}
        reviewRounds={autoReviewRounds}
        reviewSummary={autoReviewSummary}
        reviewChanges={autoReviewChanges}
        reviewSkippedReason={autoReviewSkippedReason}
        revisionText={autoRevisionText}
        revisionSummary={autoRevisionSummary}
        canUndoRevision={Boolean(autoPreRevisionSnapshot)}
        canRenderMp4={effectiveEngineStatus === 'ready' && Boolean(activeSkill)}
        isRendering={isRendering}
        disabled={isGenerating}
        onChangeScript={(val) => {
          setAutoScriptText(val);
          if (autoSuccess) setAutoSuccess(null);
          if (autoError && !autoErrorShowSettings) setAutoError(null);
        }}
        onChangeReuseSkillId={handleChangeAutoReuseSkillId}
        onStart={() => void handleRunAutoMode()}
        onCancel={handleCancelAuto}
        onChangeRevisionText={setAutoRevisionText}
        onSubmitRevision={() => void handleSubmitAutoRevision()}
        onUndoRevision={handleUndoAutoRevision}
        onSaveSkill={() => void handleSaveAutoSkill()}
        onDownloadSkillZip={() => void handleDownloadAutoSkillZip()}
        onStartPart2={handleStartAutoPart2}
        onRenderMp4={handleAutoRenderMp4}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
    ) : (
      <>
        <ScriptGeneratorPanel
          scriptText={scriptText}
          providerLabel={activeProviderLabel}
          modelLabel={activeModelLabel}
          usingBrowserKey={Boolean(userApiKeys[selectedProvider]?.trim())}
          activeSkillName={
            activeSkill?.name ??
            (isKartun2DActive ? 'Mesin Kartun 2D (Ilustrasi Cerita)' : null)
          }
          isGenerating={isGenerating}
          progress={generateProgress}
          errorMessage={generateError}
          errorShowSettings={generateErrorShowSettings}
          successMessage={generateSuccess}
          fallbackNote={fallbackNote}
          visualReviewSummary={visualReviewSummary}
          visualReviewChanges={visualReviewChanges}
          visualReviewRounds={visualReviewRounds}
          visualReviewSkippedReason={visualReviewSkippedReason}
          canRevertVisualFixes={Boolean(preVisualReviewJson)}
          disabled={isRendering}
          onChangeScript={(val) => {
            setScriptText(val);
            if (generateSuccess) setGenerateSuccess(null);
            if (generateError && !generateErrorShowSettings) setGenerateError(null);
          }}
          onGenerate={() => void handleGenerateFromScript()}
          onCancel={handleCancelGenerate}
          onRevertVisualFixes={handleRevertVisualFixes}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <SkillManagerPanel
          skills={skills}
          selectedSkillId={selectedSkillId}
          builtinEngineId={builtinEngineId}
          enginePackages={enginePackages}
          selectedEnginePackageId={selectedEnginePackageId}
          skillRuntimeError={skillRuntimeError}
          disabled={isRendering || isGenerating}
          onSelectBuiltinEngine={handleSelectBuiltinEngine}
          onSaveSkill={handleSaveSkill}
          onSelectSkill={handleSelectSkill}
          onDeleteSkill={handleDeleteSkill}
          onSaveEnginePackage={handleSaveEnginePackage}
          onSelectEnginePackage={handleSelectEnginePackage}
          onDeleteEnginePackage={handleDeleteEnginePackage}
        />
      </>
    );

  const skillManagerStandaloneElement =
    workspaceMode === 'auto' ? (
      <SkillManagerPanel
        skills={skills}
        selectedSkillId={selectedSkillId}
        builtinEngineId={builtinEngineId}
        enginePackages={enginePackages}
        selectedEnginePackageId={selectedEnginePackageId}
        skillRuntimeError={skillRuntimeError}
        disabled={isRendering || autoRunning}
        onSelectBuiltinEngine={handleSelectBuiltinEngine}
        onSaveSkill={handleSaveSkill}
        onSelectSkill={handleSelectSkill}
        onDeleteSkill={handleDeleteSkill}
        onSaveEnginePackage={handleSaveEnginePackage}
        onSelectEnginePackage={handleSelectEnginePackage}
        onDeleteEnginePackage={handleDeleteEnginePackage}
      />
    ) : null;

  const voSectionElement = (
    <VoScriptPanel
      voText={voScriptText}
      voiceSuggestion={voVoiceSuggestion}
      segments={voSegments}
      voiceStyle={voStyle}
      voMode={voMode}
      isGenerating={voIsGenerating}
      errorMessage={voError}
      errorShowSettings={voErrorShowSettings}
      successMessage={voSuccess}
      fallbackNote={voFallbackNote}
      hasMainScript={Boolean(
        (workspaceMode === 'auto' ? autoScriptText : scriptText).trim(),
      )}
      disabled={isRendering || autoRunning || isGenerating}
      onChangeVoText={(val) => {
        setVoScriptText(val);
        if (voSuccess) setVoSuccess(null);
        if (voError && !voErrorShowSettings) setVoError(null);
      }}
      onChangeVoiceStyle={setVoStyle}
      onChangeVoMode={setVoMode}
      onGenerate={() =>
        void runVoScriptGeneration(
          workspaceMode === 'auto' ? autoScriptText : scriptText,
          workspaceMode === 'auto'
            ? { studyJson: autoStudyJson || undefined, storyJson: autoStoryJson || undefined }
            : { storyJson: editorText || undefined },
        )
      }
      onOpenSettings={() => setIsSettingsOpen(true)}
    />
  );

  const activeEngineLabel = activeEnginePkg
    ? activeEnginePkg.name
    : activeSkill
      ? activeSkill.name
      : isKartun2DActive
        ? 'Mesin Kartun 2D'
        : 'Mesin Bawaan (WebGL2)';

  const activeJsonTemplate = useMemo(() => {
    if (activeEnginePkg) {
      return buildJsonTemplateForEngine({
        kind: 'skill',
        skillName: activeEnginePkg.name,
        skillMd: activeEnginePkg.formatMd,
        sampleJson: activeEnginePkg.sampleJson,
      });
    }
    if (activeSkill) {
      return buildJsonTemplateForEngine({
        kind: 'skill',
        skillName: activeSkill.name,
        skillMd: activeSkill.skillMd,
        sampleJson: activeSkill.sampleJson,
      });
    }
    return buildJsonTemplateForEngine({ kind: isKartun2DActive ? 'kartun2d' : 'webgl2' });
  }, [activeEnginePkg, activeSkill, isKartun2DActive]);

  const storyEditorElement = (
    <StoryEditor
      editorText={editorText}
      isDirty={isDirty}
      hasStory={hasStory}
      activeEngineLabel={activeEngineLabel}
      templateText={activeJsonTemplate}
      uploadedFileName={uploadedFileName}
      validationError={validationError}
      applyNotice={applyNotice}
      engineReady={effectiveEngineStatus === 'ready' && !isRendering}
      onChangeText={(val) => {
        setEditorText(val);
        if (applyNotice) setApplyNotice(null);
      }}
      onUploadFile={(file) => void handleUploadFile(file)}
      onApply={() => applyStoryText(editorText)}
      onClearCanvas={handleClearCanvas}
    />
  );

  const audioPanelElement = (
    <AudioPanel
      audioAsset={audioAsset}
      effectiveAudioUrl={effectiveAudioUrl}
      effectiveAudioDuration={effectiveAudioDuration}
      isArranged={Boolean(arrangedBuffer)}
      arrangeNotice={arrangeNotice}
      story={activeStory}
      videoDurationSeconds={timeline.totalSeconds}
      audioError={audioError}
      isDecoding={isDecodingAudio}
      sfxClips={sfxClips}
      sfxError={sfxError}
      isDecodingSfx={isDecodingSfx}
      disabled={isRendering}
      audioRef={audioRef}
      registerSfxAudioRef={registerSfxAudioRef}
      onUploadFile={(file) => void handleUploadAudio(file)}
      onRemoveAudio={handleRemoveAudio}
      onUploadSfxFile={(file) => void handleUploadSfx(file)}
      onUpdateSfxClip={handleUpdateSfxClip}
      onRemoveSfxClip={handleRemoveSfxClip}
      onApplyArrangement={handleApplyAudioArrangement}
      onResetArrangement={handleResetAudioArrangement}
      onOpenTimeline={() => setActivePage('timeline')}
      activeTargetLabel={activeEngineLabel}
      onAutoSyncComplete={handleAutoSyncComplete}
      onAutoSyncUpdate={handleAutoSyncUpdate}
      onReplayWithSong={handleReplayWithSong}
    />
  );

  const renderPanelElement = (
    <RenderPanel
      timeline={timeline}
      engineReady={effectiveEngineStatus === 'ready' && hasStory}
      previewSize={previewSize}
      isReducedPreview={
        previewSize[0] !== timeline.width || previewSize[1] !== timeline.height
      }
      hasAudio={Boolean(audioAsset || sfxClips.length > 0)}
      h264Supported={
        activeEnginePkg && enginePkgExportSupport
          ? enginePkgExportSupport.mp4VideoSupported
          : h264Supported
      }
      h264Reason={
        activeEnginePkg && enginePkgExportSupport
          ? enginePkgExportSupport.reason
          : h264Reason
      }
      audioEncoderSupported={
        activeEnginePkg && enginePkgExportSupport
          ? enginePkgExportSupport.mp4AudioSupported
          : true
      }
      audioEncoderReason={
        activeEnginePkg && enginePkgExportSupport
          ? enginePkgExportSupport.audioReason
          : null
      }
      webmSupported={Boolean(activeEnginePkg && enginePkgExportSupport?.webmSupported)}
      renderState={renderState}
      progress={renderProgress}
      wakeLockActive={wakeLockActive}
      errorMessage={renderError}
      result={renderResult}
      onStartRender={() => void handleStartRender()}
      onStartWebmRender={activeEnginePkg ? () => void handleStartWebmRender() : undefined}
      onCancelRender={handleCancelRender}
    />
  );

  const visualCheckElement = activeEnginePkg ? (
    <VisualCheckPanel
      packageName={activeEnginePkg.name}
      storyData={enginePkgStory}
      durationSeconds={enginePkgDuration}
      engineReady={effectiveEngineStatus === 'ready'}
      disabled={isRendering}
      getClient={() => enginePkgClientRef.current}
      onJumpToTime={(tSec) => {
        stopPlayback();
        const target = Math.max(
          0,
          Math.min(Math.round(tSec * timeline.fps), Math.max(0, timeline.totalFrames - 1)),
        );
        drawFrame(target);
        seekAudioToFrame(target);
      }}
    />
  ) : null;

  const stageControlsElement = (
    <StageControls
      story={activeStory}
      timeline={timeline}
      activeShotIndex={activeShotIndex}
      engineReady={effectiveEngineStatus === 'ready' && !isRendering}
      capabilities={capabilities}
      onSelectShot={handleSelectShot}
    />
  );

  return (
    <div
      data-ui-mode={uiMode}
      className={`min-h-dvh flex flex-col bg-[#111315] text-[#f3f4f6] ${
        isMobileMode ? 'overflow-x-hidden' : ''
      } ${activePage === 'timeline' ? 'lg:h-dvh lg:overflow-hidden' : ''}`}
    >
      {/* Hidden DOM node forcing browser to download Montserrat 800 weight */}
      <span className="font-warmup-montserrat" aria-hidden="true">
        PART 1 BERSAMBUNG UnimateStudio
      </span>

      {/* Top Navigation Bar (single-row 3-zone contract) */}
      <header className="sticky top-0 z-30 h-14 shrink-0 bg-[#111315]/95 backdrop-blur border-b border-[#23272e]">
        <div
          className={`${
            isMobileMode
              ? 'max-w-lg px-3 gap-2'
              : activePage === 'timeline'
                ? 'w-full max-w-none px-4 gap-6'
                : 'max-w-[1440px] px-4 xl:px-6 gap-6'
          } mx-auto h-full flex items-center justify-between`}
        >
          <button
            type="button"
            onClick={() => setActivePage('home')}
            className={`${
              isMobileMode ? 'text-[13px] max-w-[152px] truncate' : 'text-base sm:text-lg'
            } font-extrabold tracking-tight text-[#f3f4f6] hover:text-[#ffd23f] transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            UsupStudioRendering
          </button>

          {!isMobileMode && (
            <nav
              aria-label="Navigasi utama"
              className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#9aa3ad]"
            >
              <button
                type="button"
                data-testid="nav-home"
                onClick={() => setActivePage('home')}
                className={`transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePage === 'home' ? 'text-[#ffd23f]' : 'hover:text-[#f3f4f6]'
                }`}
              >
                Beranda
              </button>
              <button
                type="button"
                data-testid="nav-studio"
                onClick={() => setActivePage('studio')}
                className={`transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePage === 'studio' ? 'text-[#ffd23f]' : 'hover:text-[#f3f4f6]'
                }`}
              >
                Studio
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                className="hover:text-[#f3f4f6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Pengaturan
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="btn-toggle-timeline-mode"
              onClick={() =>
                setActivePage((prev) => (prev === 'timeline' ? 'studio' : 'timeline'))
              }
              title={activePage === 'timeline' ? 'Kembali ke Studio' : 'Buka Editor Timeline Audio'}
              className={`${isMobileMode ? 'min-h-[44px] px-2.5' : 'min-h-[38px] px-3'} inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activePage === 'timeline'
                  ? 'bg-[#2a2414] border-[#ffd23f] text-[#ffd23f]'
                  : 'bg-[#1c2026] border-[#2c323b] text-[#e5e7eb] hover:bg-[#262b33]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{activePage === 'timeline' ? 'Studio' : 'Timeline'}</span>
            </button>
            {isMobileMode && (
              <button
                type="button"
                data-testid="btn-mobile-settings"
                onClick={() => setIsSettingsOpen(true)}
                aria-label="Pengaturan"
                title="Pengaturan Penyedia AI"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#1c2026] border border-[#2c323b] text-[#e5e7eb] hover:bg-[#262b33] transition-colors cursor-pointer shrink-0"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              data-testid="btn-switch-ui-mode"
              onClick={handleToggleUiMode}
              title={isMobileMode ? 'Ganti ke Mode Desktop' : 'Ganti ke Mode HP'}
              className={`${isMobileMode ? 'min-h-[44px]' : 'min-h-[38px]'} inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#d1d5db] hover:bg-[#262b33] transition-colors cursor-pointer whitespace-nowrap shrink-0`}
            >
              {isMobileMode ? (
                <>
                  <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Desktop</span>
                </>
              ) : (
                <>
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mode HP</span>
                </>
              )}
            </button>

            {activePage === 'studio' && (
              <button
                type="button"
                onClick={() => void bootstrapEngine()}
                disabled={engineStatus === 'loading' || isRendering}
                aria-label="Muat Ulang Mesin"
                title="Muat Ulang Mesin"
                className={`${isMobileMode ? 'min-h-[44px] px-2.5' : 'min-h-[38px] px-3'} inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${engineStatus === 'loading' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {!isMobileMode && <span>Muat Ulang Mesin</span>}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Dedicated Home Page */}
      {activePage === 'home' && (
        <HomePage
          projects={projects}
          activeProjectId={activeProject?.id ?? null}
          activeEngineName={
            activeEnginePkg?.name ??
            activeSkill?.name ??
            (activePromptSkill
              ? `WebGL2 · ${activePromptSkill.name}`
              : isKartun2DActive
                ? 'Mesin Kartun 2D (Ilustrasi Cerita)'
                : 'Mesin Bawaan (WebGL2)')
          }
          installedEngineCount={enginePackages.length}
          installedSkillCount={skills.length}
          hasNarratorAudio={Boolean(audioAsset)}
          sfxCount={sfxClips.length}
          onOpenStudio={() => setActivePage('studio')}
          onOpenTimeline={() => setActivePage('timeline')}
          onOpenRender={() => {
            setActivePage('studio');
            if (isMobileMode) {
              setMobileTab('pratinjau');
            } else {
              setStudioTab('render');
            }
          }}
          onSelectProject={(projectId) => {
            handleSelectProject(projectId);
            setActivePage('studio');
          }}
          onCreateProject={() => {
            handleCreateProject(`Proyek ${projects.length + 1}`, '');
            setActivePage('studio');
          }}
        />
      )}

      {/* Dedicated Full-Page Audio & SFX Timeline Editor */}
      {activePage === 'timeline' && (
        <TimelineEditorPage
          projectTitle={
            activeProject?.title ?? (hasStory && activeStory.judul ? activeStory.judul : 'Proyek Baru')
          }
          timeline={timeline}
          sceneLabels={timelineSceneLabels}
          initialFrame={frameRef.current}
          engineStatus={effectiveEngineStatus}
          errorMessage={effectiveErrorMessage}
          isSkillActive={Boolean(activeSkill || activeEnginePkg || isKartun2DActive)}
          engineLabel={
            activeEnginePkg?.name ??
            activeSkill?.name ??
            (isKartun2DActive ? 'Mesin Kartun 2D (Ilustrasi Cerita)' : 'Mesin Bawaan (WebGL2)')
          }
          previewSize={previewSize}
          isPlaying={isPlaying}
          isRendering={isRendering}
          audioAsset={audioAsset}
          effectiveAudioBuffer={effectiveAudioBuffer}
          effectiveAudioDuration={effectiveAudioDuration}
          isArranged={Boolean(arrangedBuffer)}
          narratorOffsetSeconds={narratorOffsetSeconds}
          narratorVolume={narratorVolume}
          narratorMuted={narratorMuted}
          isDecodingAudio={isDecodingAudio}
          audioError={audioError}
          sfxClips={sfxClips}
          isDecodingSfx={isDecodingSfx}
          sfxError={sfxError}
          subscribeFrame={subscribeFrame}
          copyActiveCanvasTo={copyActiveCanvasTo}
          onCommitFrame={handleCommitCurrentFrame}
          onRetryEngine={() =>
            activeEnginePkg || activeSkill ? handleSelectSkill(null) : void bootstrapEngine()
          }
          onBackToStudio={() => setActivePage('studio')}
          onOpenRender={() => {
            setActivePage('studio');
            if (isMobileMode) {
              setMobileTab('pratinjau');
            } else {
              setStudioTab('render');
            }
          }}
          onTogglePlay={handleTogglePlay}
          onScrubFrame={(frame, silentReact) => handleScrubFrame(frame, { silentReact })}
          onUploadNarrator={(file) => void handleUploadAudio(file)}
          onRemoveNarrator={handleRemoveAudio}
          onUpdateNarratorMix={handleUpdateNarratorMix}
          onUploadSfx={(file) => void handleUploadSfx(file)}
          onUpdateSfxClip={handleUpdateSfxClip}
          onDuplicateSfxClip={handleDuplicateSfxClip}
          onRemoveSfxClip={handleRemoveSfxClip}
        />
      )}

      {/* Single persistent Studio workspace tree (kept mounted via hidden so #out, #skill-out, audio & sandbox never unmount) */}
      <main
        className={`${
          activePage === 'studio' ? 'flex-1' : 'hidden'
        } w-full mx-auto ${
          isMobileMode
            ? 'max-w-lg px-3 py-3 pb-24 space-y-3 overflow-x-hidden'
            : 'max-w-[1440px] px-4 xl:px-6 py-4 space-y-4'
        }`}
        data-font-status={fontStatus}
      >
        <CompatibilityNotice report={capabilities} />

        <div
          className={
            isMobileMode
              ? 'flex flex-col gap-3'
              : 'grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)_328px] xl:grid-cols-[232px_minmax(0,1fr)_364px] gap-5 items-start'
          }
        >
          {/* Left sidebar: Minimalist vertical feature tabs (Desktop) / Proyek tab (HP) */}
          <aside
            className={
              isMobileMode
                ? mobileTab === 'proyek'
                  ? 'min-w-0'
                  : 'hidden'
                : 'order-1 lg:col-start-1 lg:row-start-1 lg:sticky lg:top-[72px] lg:max-h-[calc(100dvh-88px)] lg:overflow-y-auto min-w-0'
            }
          >
            {isMobileMode ? (
              projectPanelElement
            ) : (
              <nav
                aria-label="Menu fitur studio"
                className="rounded-xl bg-[#181b20] border border-[#262b31] p-2 flex flex-col gap-1"
              >
                {(
                  [
                    { id: 'generator', label: 'Generator AI', Icon: Sparkles },
                    { id: 'naskah', label: 'Naskah & JSON', Icon: FileText },
                    { id: 'visual', label: 'Cek Visual', Icon: Eye },
                    { id: 'mesin', label: 'Skill & Mesin', Icon: Boxes },
                    { id: 'vo', label: 'Naskah VO', Icon: Mic },
                    { id: 'audio', label: 'Audio & SFX', Icon: Volume2 },
                    { id: 'adegan', label: 'Adegan & Kualitas', Icon: Sliders },
                    { id: 'render', label: 'Render MP4', Icon: Film },
                    { id: 'proyek', label: 'Proyek', Icon: FolderKanban },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const isActive = studioTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      data-testid={`studio-tab-${id}`}
                      onClick={() => setStudioTab(id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-left ${
                        isActive
                          ? 'bg-[#2a2414] text-[#ffd23f]'
                          : 'text-[#9aa3ad] hover:text-[#f3f4f6] hover:bg-[#1f242b]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
                <div className="my-1.5 border-t border-[#262b31]" />
                <button
                  type="button"
                  onClick={() => setActivePage('timeline')}
                  className="w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#7dd3fc] hover:bg-[#14232c] transition-colors cursor-pointer whitespace-nowrap text-left"
                >
                  <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">Buka Timeline</span>
                </button>
              </nav>
            )}
          </aside>

          {/* Right sticky 9:16 preview (Desktop) / Top of Pratinjau tab (HP) */}
          <div
            className={
              isMobileMode
                ? mobileTab === 'pratinjau'
                  ? 'order-1 min-w-0'
                  : 'hidden'
                : 'order-3 lg:col-start-3 lg:row-start-1 lg:sticky lg:top-[72px] min-w-0'
            }
          >
            {previewElement}
          </div>

          {/* Center column: Active minimalist tab (Desktop) / Active bottom nav tab (HP) */}
          <div
            className={
              isMobileMode
                ? mobileTab === 'proyek'
                  ? 'hidden'
                  : 'order-2 flex flex-col gap-4 min-w-0'
                : 'order-2 lg:col-start-2 lg:row-start-1 flex flex-col gap-4 min-w-0'
            }
          >
            {/* Active tab panels (Desktop shows only the selected tab; Mobile preserves existing tab grouping) */}
            {isMobileMode ? (
              <>
                <div className={mobileTab === 'prompt' ? 'flex flex-col gap-4' : 'hidden'}>
                  {modeToggleHeadingElement}
                  {skillManagerStandaloneElement}
                  {generatorSectionElement}
                  {voSectionElement}
                </div>

                <div className={mobileTab === 'naskah' ? 'flex flex-col gap-4' : 'hidden'}>
                  {activeProject && activePart && (
                    <section className="rounded-xl bg-[#181b20] border border-[#262b31] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold text-[#f3f4f6] truncate">
                          {activeProject.title} · {activePart.title}
                        </h2>
                        <span className="text-[11px] text-[#8b949e] shrink-0">
                          {projectSaveStatus === 'saving' ? 'Menyimpan...' : 'Tersimpan'}
                        </span>
                      </div>
                      <label htmlFor="mobile-part-script" className="block text-[11px] text-[#9aa3ad]">
                        Naskah part aktif
                      </label>
                      <textarea
                        id="mobile-part-script"
                        value={workspaceMode === 'auto' ? autoScriptText : scriptText}
                        onChange={(e) => {
                          setAutoScriptText(e.target.value);
                          setScriptText(e.target.value);
                        }}
                        rows={4}
                        placeholder="Tulis atau tempel naskah untuk part ini..."
                        className="w-full rounded-lg bg-[#111317] border border-[#2c323b] px-3 py-2 text-sm text-[#e5e7eb] placeholder:text-[#5c6470] resize-y focus:outline-none focus:border-[#ffd23f]"
                      />
                    </section>
                  )}
                  {storyEditorElement}
                  {visualCheckElement}
                  {audioPanelElement}
                </div>

                <div className={mobileTab === 'pratinjau' ? 'flex flex-col gap-4' : 'hidden'}>
                  {renderPanelElement}
                  {stageControlsElement}
                </div>
              </>
            ) : (
              <>
                {studioTab === 'generator' && (
                  <div className="flex flex-col gap-4">
                    {modeToggleHeadingElement}
                    {activePromptSkill && (
                      <div className="rounded-lg bg-[#242014] border border-[#6b531b] px-4 py-2.5 text-xs text-[#fde68a] flex items-center justify-between gap-3">
                        <span className="truncate">
                          Skill Claude aktif: <strong>{activePromptSkill.name}</strong> (dipasangkan dengan WebGL2)
                        </span>
                        <button
                          type="button"
                          onClick={() => setStudioTab('mesin')}
                          className="text-[11px] font-semibold text-[#ffd23f] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Kelola
                        </button>
                      </div>
                    )}
                    {generatorSectionElement}
                  </div>
                )}

                {studioTab === 'naskah' && storyEditorElement}

                {studioTab === 'visual' &&
                  (visualCheckElement ?? (
                    <section className="rounded-xl bg-[#181b20] border border-[#262b31] p-6 text-center space-y-3">
                      <Eye className="w-6 h-6 text-[#6b7280] mx-auto" aria-hidden="true" />
                      <div className="space-y-1">
                        <h2 className="text-sm font-semibold text-[#f3f4f6]">
                          Cek Visual Paket Mesin v1
                        </h2>
                        <p className="text-xs text-[#9aa3ad] max-w-md mx-auto leading-relaxed">
                          Panel pemeriksaan thumbnail per adegan aktif saat menggunakan Paket Mesin v1 (manifest.json). Untuk Mesin Bawaan atau Skill Claude, gunakan tombol putar pada pratinjau di sebelah kanan atau buka Timeline.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStudioTab('mesin')}
                        className="min-h-[38px] inline-flex items-center justify-center px-4 py-1.5 rounded-lg bg-[#1c2026] border border-[#2c323b] text-xs font-semibold text-[#e5e7eb] hover:bg-[#262b33] cursor-pointer"
                      >
                        Buka Skill &amp; Mesin
                      </button>
                    </section>
                  ))}

                {studioTab === 'mesin' && skillManagerStandaloneElement}

                {studioTab === 'vo' && voSectionElement}

                {/* Keep AudioPanel mounted via hidden so narrator & SFX <audio> elements stay alive in Timeline and other tabs */}
                <div className={studioTab === 'audio' ? '' : 'hidden'}>{audioPanelElement}</div>

                {studioTab === 'adegan' && (
                  <div className="flex flex-col gap-4">
                    <PreviewQualityControls
                      previewSize={previewSize}
                      previewQuality={previewQuality}
                      previewFpsCap={previewFpsCap}
                      nativeFps={timeline.fps}
                      disabled={effectiveEngineStatus !== 'ready' || isRendering || !hasStory}
                      surface
                      onSelectPreviewQuality={handleSelectPreviewQuality}
                      onSelectPreviewFpsCap={setPreviewFpsCap}
                    />
                    <SceneJumpControls
                      shots={hasStory ? activeStory.shots : []}
                      sceneJumpItems={
                        !hasStory
                          ? []
                          : activeEnginePkg
                            ? enginePkgScenes.map((s) => ({
                                label: s.label,
                                durationSeconds: s.durationSeconds,
                              }))
                            : isKartun2DActive
                              ? kartun2dStory.shots.map((s, idx) => ({
                                  label: s.label || s.latar || `Adegan ${idx + 1}`,
                                  durationSeconds: s.durasi,
                                }))
                              : undefined
                      }
                      activeShotIndex={activeShotIndex}
                      disabled={effectiveEngineStatus !== 'ready' || isRendering || !hasStory}
                      surface
                      onSelectShot={handleSelectShot}
                    />
                    {stageControlsElement}
                  </div>
                )}

                {studioTab === 'render' && renderPanelElement}

                {studioTab === 'proyek' && projectPanelElement}
              </>
            )}
          </div>
        </div>
      </main>

      {isMobileMode && activePage === 'studio' && (
        <MobileBottomNav activeTab={mobileTab} onSelectTab={setMobileTab} />
      )}

      {/* Isolated sandbox iframe for uploaded/generated legacy skill engines (NO allow-same-origin, NO network via CSP) */}
      {activeSkill && skillSrcDoc && (
        <iframe
          key={`${activeSkill.id}:${autoSkillRev}`}
          ref={skillIframeRef}
          title={`Sandbox Skill ${activeSkill.name}`}
          data-testid="skill-sandbox-iframe"
          sandbox="allow-scripts"
          srcDoc={skillSrcDoc}
          className="fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0 pointer-events-none"
          aria-hidden="true"
        />
      )}

      {/* Isolated sandbox iframe for new-format v1 ES-module engine packages (changing package = fresh iframe) */}
      {activeEnginePkg && (
        <iframe
          key={`engine-v1:${activeEnginePkg.id}`}
          ref={enginePkgIframeRef}
          title={`Sandbox Mesin ${activeEnginePkg.name}`}
          data-testid="engine-v1-sandbox-iframe"
          sandbox="allow-scripts"
          srcDoc={ENGINE_PACKAGE_SANDBOX_SRCDOC}
          onLoad={(e) => {
            e.currentTarget.dataset.loaded = 'true';
          }}
          className="fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0 pointer-events-none"
          aria-hidden="true"
        />
      )}

      <DevNoticeModal isOpen={showDevNotice} onClose={() => setShowDevNotice(false)} />

      <SettingsModal
        isOpen={isSettingsOpen}
        providers={providers}
        savedProvider={selectedProvider}
        savedModel={selectedModel}
        savedUserApiKeys={userApiKeys}
        savedCustomModels={customModels}
        onSave={handleSaveSettings}
        onRefreshProviders={() => void refreshProviders()}
        onClose={() => setIsSettingsOpen(false)}
      />
    </div>
  );
}
