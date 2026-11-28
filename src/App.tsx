import { ResultTransfer } from './components/ResultTransfer';
import { mergeImportedResult, type ResultFile } from './utils/resultFiles';
import { SceneDescriptionDialog } from './components/SceneDescriptionDialog';
import { generateSceneBatches, type SceneBatchProgress } from './utils/sceneBatches';
import { useWorkspaceUI } from './components/WorkspaceUI';
import { ProcessingScreen } from './components/ProcessingScreen';
import { transcribeAudioFile, audioTimestamp } from './utils/audioUpload';
import { SubtitleProvider } from './types';
import React, { useState, useEffect } from 'react';
import { SAMPLE_VIDEOS } from './data/sampleVideos';
import { SubtitleList } from './components/SubtitleList';
import { VideoAnnotationResult, AgentWorkflowStep, SceneAnnotation, SceneInput, SubtitleAnnotation } from './types';
import { Header } from './components/Header';
import { SnapshotViewer } from './components/SnapshotViewer';
import { SuitabilityBadge } from './components/SuitabilityBadge';
import { SceneList } from './components/SceneList';
import { TimelineTrack } from './components/TimelineTrack';
import { WorkflowStepsVisualizer } from './components/WorkflowStepsVisualizer';
import { JsonInspector } from './components/JsonInspector';
import { ValidationReport } from './components/ValidationReport';
import { ManualAnnotationEditor } from './components/ManualAnnotationEditor';
import { EventSetupModal } from './components/EventSetupModal';
import { UploadBentoPortal } from './components/UploadBentoPortal';
import { ModelSelectorModal } from './components/ModelSelectorModal';
import { DEFAULT_MODEL_ID, AVAILABLE_MODELS, resolveModelSelection, GEMINI_FALLBACK_MODEL_ID } from './data/models';
import { formatSecondsToTimestamp, parseTimestampToSeconds } from './utils/timeUtils';
import { MapPin, Clock, Sparkles, Edit3, Globe, Layers, AlertTriangle, Zap, ArrowRightLeft, ShieldCheck, ArrowRight, AudioLines } from 'lucide-react';
import { AcesLogo } from './components/AcesLogo';

export default function App() {
  const [previewScene, setPreviewScene] = useState<SceneAnnotation | null>(null);
  const [mode, setMode] = useState<'home' | 'scenes' | 'subtitles'>('home');
  const [processingStep, setProcessingStep] = useState('Preparing your upload');
  const [batchProgress, setBatchProgress] = useState<SceneBatchProgress | null>(null);
  // Active annotation result
  const [annotationResult, setAnnotationResult] = useState<VideoAnnotationResult | null>(null);
  const [hasStartedGeneration, setHasStartedGeneration] = useState<boolean>(false);

  // Active scene index for inspector
  const [activeSceneIndex, setActiveSceneIndex] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(30);

  // UI Tabs & Modals
  const [activeTab, setActiveTab] = useState<'annotations' | 'timeline' | 'json' | 'workflow'>('annotations');
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingScene, setEditingScene] = useState<SceneAnnotation | null>(null);

  // Custom Event Setup Parameters Modal State
  const [isSetupModalOpen, setIsSetupModalOpen] = useState<boolean>(false);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('j2-activity', { detail: isEditorOpen ? 'editing' : isSetupModalOpen ? 'setup' : activeTab }));
  }, [activeTab, isEditorOpen, isSetupModalOpen]);
  const [configuredScenes, setConfiguredScenes] = useState<SceneInput[]>([]);
  const [globalBackground, setGlobalBackground] = useState<string>('');

  // Selected AI Model & Quota Fallback
  const [subtitleProvider, setSubtitleProvider] = useState<SubtitleProvider>('deepgram');
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    return resolveModelSelection(localStorage.getItem('j2_selected_gemini_model'));
  });
  const [autoFallback, setAutoFallback] = useState<boolean>(() => {
    const saved = localStorage.getItem('j2_auto_fallback');
    return saved !== null ? saved === 'true' : true;
  });
  const { isModelModalOpen, setIsModelModalOpen } = useWorkspaceUI();
  const [quotaExhaustedAlert, setQuotaExhaustedAlert] = useState<{ model: string; suggestedFallback: string } | null>(null);
  const [fallbackSuccessNotice, setFallbackSuccessNotice] = useState<{ originalModel: string; usedModel: string } | null>(null);

  // Agent Pipeline state
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);

  // API Status & Error Warnings (e.g. Vercel environment variables)
  const [apiError, setApiError] = useState<string | null>(null);
  const [keyMissingWarning, setKeyMissingWarning] = useState<boolean>(false);
  const [keyStatus, setKeyStatus] = useState<{
    hasApiKey: boolean;
    hasGeminiKey: boolean;
    hasOpenRouterKey: boolean;
  }>({ hasApiKey: true, hasGeminiKey: true, hasOpenRouterKey: false });

  const handleSelectModel = (modelId: string) => {
    setSelectedModel(modelId);
    localStorage.setItem('j2_selected_gemini_model', modelId);
    setQuotaExhaustedAlert(null);
  };

  const handleToggleAutoFallback = (enabled: boolean) => {
    setAutoFallback(enabled);
    localStorage.setItem('j2_auto_fallback', String(enabled));
  };

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`Backend health check failed (HTTP ${res.status}). Check the Vercel runtime logs; API key status could not be verified.`);
        return res.json();
      })
      .then((data) => {
        if (data) {
          setKeyStatus({
            hasApiKey: data.hasApiKey ?? false,
            hasGeminiKey: data.hasGeminiKey ?? false,
            hasOpenRouterKey: data.hasOpenRouterKey ?? false
          });
          if (data.hasApiKey === false) {
            setKeyMissingWarning(true);
          }
        }
      })
      .catch((error) => {
        setApiError(error instanceof Error ? error.message : 'Backend health check failed. API key status could not be verified.');
      });
  }, []);
  // Reset handler
  const handleReset = () => {
    setPreviewScene(null);
    setMode('home');
    setConfiguredScenes([]);
    setApiError(null);
    setAnnotationResult(null);
    setHasStartedGeneration(false);
    setActiveSceneIndex(0);
  };

  // Run full multimodal agent pipeline on input scenes, snapshots, and optional audio
  const runAgentPipelineOnScenes = async (
    scenesInput: SceneInput[],
    bgContext?: string,
    audioFile?: File,
    audioFileName?: string
  ) => {
    if (!scenesInput || scenesInput.length === 0) return;

    setPreviewScene(null);
    setAnnotationResult(null);
    setConfiguredScenes(scenesInput);
    setBatchProgress(null);
    setGlobalBackground(bgContext || '');
    setIsAnalyzing(true);
    setHasStartedGeneration(true);
    setActiveTab('workflow');
    setCurrentStepIndex(0);

    setMode('scenes');
    setApiError(null);
    setProcessingStep('Preparing your upload');
    try {
      const audioResult = audioFile ? await transcribeAudioFile(audioFile, {
        subtitleProvider, autoFallback, onProgress: setProcessingStep
      }) : undefined;
      const totalSec = audioResult?.duration || scenesInput.length * 15;
      setDuration(totalSec);
      const result = await generateSceneBatches(scenesInput, {
        initialBackground: bgContext, durationSeconds: totalSec,
        subtitleProvider, model: selectedModel, autoFallback
      }, setProcessingStep, fetch, setBatchProgress, partial => {
        if (audioResult) partial.subtitles = audioResult.subtitles;
        setAnnotationResult(partial);
      });
      if (audioResult) result.subtitles = audioResult.subtitles;
      setAnnotationResult(result);
      setActiveSceneIndex(0);
      setActiveTab('annotations');
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Generation failed. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleJumpToTime = (seconds: number) => {
    setCurrentTime(seconds);
    if (annotationResult && annotationResult.scenes.length > 0) {
      const idx = Math.min(Math.floor(seconds / 15), annotationResult.scenes.length - 1);
      if (idx >= 0) setActiveSceneIndex(idx);
    }
  };

  // Scene Editing
  const handleSaveScene = (updatedScene: SceneAnnotation) => {
    if (!annotationResult) return;
    const existingIdx = annotationResult.scenes.findIndex((s) => s.scene_id === updatedScene.scene_id);
    let newScenes = [...annotationResult.scenes];

    if (existingIdx >= 0) {
      newScenes[existingIdx] = updatedScene;
    } else {
      newScenes.push(updatedScene);
      newScenes.sort((a, b) => a.scene_id - b.scene_id);
    }

    setAnnotationResult({
      ...annotationResult,
      scenes: newScenes
    });
  };

  const handleDeleteScene = (sceneId: number) => {
    if (!annotationResult) return;
    const newScenes = annotationResult.scenes
      .filter((s) => s.scene_id !== sceneId)
      .map((s, idx) => ({ ...s, scene_id: idx + 1 }));

    setAnnotationResult({
      ...annotationResult,
      scenes: newScenes
    });
  };

  const handleReviseScene = async (sceneId: number, feedback: string) => {
    if (!annotationResult) return;
    const targetScene = annotationResult.scenes.find((s) => s.scene_id === sceneId);
    if (!targetScene) return;

    try {
      const res = await fetch('/api/revise-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-J2-Request': '1' },
        body: JSON.stringify({
          sceneId,
          currentDescription: targetScene.narrative_description,
          feedback,
          rawDescription: targetScene.raw_description,
          startImage: targetScene.start_image,
          initialBackground: globalBackground,
          sceneBackground: targetScene.initial_background,
          previousSceneDescriptions: annotationResult.scenes.filter(scene => scene.scene_id !== sceneId).map(({ scene_id, narrative_description }) => ({ scene_id, narrative_description })),
          model: selectedModel,
          autoFallback
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data._fellBackFrom) {
          setFallbackSuccessNotice({
            originalModel: data._fellBackFrom,
            usedModel: data._modelUsed || 'Gemini 3.1 Flash Lite'
          });
        }
        if (data.revised_description) {
          const updatedScenes = annotationResult.scenes.map((sc) => {
            if (sc.scene_id === sceneId) {
              return {
                ...sc,
                narrative_description: data.revised_description
              };
            }
            return sc;
          });
          setAnnotationResult({
            ...annotationResult,
            scenes: updatedScenes
          });
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 429 || errData.isQuotaExhausted) {
          setQuotaExhaustedAlert({
            model: errData.modelUsed || selectedModel,
            suggestedFallback: errData.suggestedFallback || GEMINI_FALLBACK_MODEL_ID
          });
        }
      }
    } catch (err) {
      console.error('Failed to revise scene:', err);
    }
  };

  // Subtitle Handlers
  const handleAddSubtitle = () => {
    if (!annotationResult) return;
    const nextId = (annotationResult.subtitles?.length || 0) + 1;
    const newSub: SubtitleAnnotation = {
      subtitle_id: nextId,
      start_time: '00:00:00.000',
      end_time: '00:00:05.000',
      type: 'Spoken words',
      text: 'New spoken subtitle line...'
    };
    setAnnotationResult({
      ...annotationResult,
      subtitles: [...(annotationResult.subtitles || []), newSub]
    });
  };

  const handleDeleteSubtitle = (subId: number) => {
    if (!annotationResult?.subtitles) return;
    const updatedSubs = annotationResult.subtitles
      .filter((s) => s.subtitle_id !== subId)
      .map((s, idx) => ({ ...s, subtitle_id: idx + 1 }));

    setAnnotationResult({
      ...annotationResult,
      subtitles: updatedSubs
    });
  };

  const handleEditSubtitle = (sub: SubtitleAnnotation) => {
    const newText = prompt('Edit subtitle text:', sub.text);
    if (newText !== null && annotationResult?.subtitles) {
      const updatedSubs = annotationResult.subtitles.map((s) =>
        s.subtitle_id === sub.subtitle_id ? { ...s, text: newText.trim() } : s
      );
      setAnnotationResult({
        ...annotationResult,
        subtitles: updatedSubs
      });
    }
  };

  const [subtitleBusy, setSubtitleBusy] = useState(false);
  const importResults = (file: ResultFile) => {
    setAnnotationResult(previous => mergeImportedResult(previous, file));
    if (file.kind === 'scenes') setConfiguredScenes(file.result.scenes.map(scene => ({
      id: String(scene.scene_id), scene_id: scene.scene_id,
      start_image: scene.start_image || scene.snapshot_image,
      snapshot_image: scene.snapshot_image || scene.start_image,
      raw_description: scene.raw_description || '',
      initial_background: scene.initial_background
    })));
    setPreviewScene(null);
    setActiveSceneIndex(0);
    setCurrentTime(0);
    setApiError(null);
  };
  const subtitlePanel = <><ResultTransfer kind="subtitles" result={annotationResult} disabled={subtitleBusy} onImport={importResults}/><SubtitleList
    onBusyChange={setSubtitleBusy}
    subtitleProvider={subtitleProvider} onSubtitleProviderChange={setSubtitleProvider}
    subtitles={annotationResult?.subtitles || []} currentTime={currentTime}
    onJumpToTime={handleJumpToTime} onEditSubtitle={handleEditSubtitle}
    onAddSubtitle={handleAddSubtitle} onDeleteSubtitle={handleDeleteSubtitle}
    onSubtitlesGenerated={subtitles => setAnnotationResult(previous => ({
      ...(previous || { video_duration: '00:00:00.000', suitability: { status: 'suitable', category: null, confidence: 1, reason: '' }, scenes: [] }), subtitles
    }))} selectedModel={selectedModel} autoFallback={autoFallback}
  /></>;
  return (
    <div className="min-h-screen flex flex-col">
      <Header currentTitle={mode === 'subtitles' ? 'Subtitles' : 'Scene descriptions'}
        onRunAgentAnalysis={() => setIsSetupModalOpen(true)} isAnalyzing={isAnalyzing}
        annotationResult={annotationResult} activeTab={activeTab} setActiveTab={setActiveTab}
        onResetVideo={handleReset} hasVideo={mode !== 'home'} selectedModel={selectedModel}
        onOpenModelSelector={() => setIsModelModalOpen(true)} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6">
        {isAnalyzing ? <ProcessingScreen step={processingStep} scenes={configuredScenes} progress={batchProgress} readyScenes={annotationResult?.scenes} onOpenScene={setPreviewScene} /> : <>
          {apiError && <div role="alert" className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm font-medium text-rose-300">{apiError}</div>}
          {mode === 'home' ? (
            <section className="aces-start">
              <div className="aces-hero-stage">
                <div className="aces-hero-glow" aria-hidden="true" />
                <AcesLogo size={220} label="Aces Intelligence" />
              </div>
              <p className="aces-eyebrow">ACES INTELLIGENCE · VIDEO STUDIO</p>
              <h1>Video Annotation</h1>
              <p className="aces-start-lead">
                Create factual scene descriptions from ordered frame snapshots or generate precision-timed subtitles from audio.
              </p>

              <div className="aces-mode-grid">
                <button
                  type="button"
                  className="aces-mode-card aces-mode-card-primary"
                  onClick={() => { setMode('scenes'); setIsSetupModalOpen(true); }}
                >
                  <div className="space-y-5">
                    <div className="aces-mode-card-top">
                      <span className="aces-mode-icon"><Layers size={21} aria-hidden="true" /></span>
                      <span className="aces-mode-tag">Snapshots</span>
                    </div>
                    <div className="aces-mode-body">
                      <h2>Generate scene descriptions</h2>
                      <p>Upload frame snapshots with optional Tagalog or English guidance to build detailed visual narratives in batches.</p>
                    </div>
                  </div>
                  <span className="aces-mode-cta">
                    <span>Start scene workflow</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </button>

                <button
                  type="button"
                  className="aces-mode-card"
                  onClick={() => setMode('subtitles')}
                >
                  <div className="space-y-5">
                    <div className="aces-mode-card-top">
                      <span className="aces-mode-icon"><AudioLines size={21} aria-hidden="true" /></span>
                      <span className="aces-mode-tag">Audio</span>
                    </div>
                    <div className="aces-mode-body">
                      <h2>Generate subtitles</h2>
                      <p>Transcribe single or multi-part audio clips into balanced, timestamped dialogue and sound cue entries.</p>
                    </div>
                  </div>
                  <span className="aces-mode-cta">
                    <span>Open subtitle studio</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </button>
              </div>

              <div className="aces-landing-meta" aria-label="Workspace capabilities">
                <span><i className="aces-meta-dot" aria-hidden="true" />Batch snapshot pipeline</span>
                <span><i className="aces-meta-dot" aria-hidden="true" />Tagalog &amp; English guidance</span>
                <span><i className="aces-meta-dot" aria-hidden="true" />JSON · PDF · SRT · VTT export</span>
              </div>
            </section>
          ) : mode === 'subtitles' ? subtitlePanel : <>
            <div className="aces-section-heading">
              <div>
                <p className="aces-eyebrow mb-1">SCENE WORKSPACE</p>
                <h1>Scene descriptions</h1>
                <p>Snapshots are processed in batches of up to 5, one batch at a time.</p>
              </div>
              <button className="aces-primary" onClick={() => setIsSetupModalOpen(true)}>{annotationResult ? 'Edit uploads' : 'Upload snapshots'}</button>
            </div>
            <ResultTransfer kind="scenes" result={annotationResult} disabled={isAnalyzing} onImport={importResults}/>
            {annotationResult && <>
              <details className="aces-details-panel"><summary>Preview snapshots &amp; validation</summary><div className="mt-4 grid gap-4 md:grid-cols-2"><SnapshotViewer scenes={annotationResult.scenes} activeSceneIndex={activeSceneIndex} onSelectScene={setActiveSceneIndex} annotationResult={annotationResult}/><ValidationReport annotationResult={annotationResult}/></div></details>
              <SceneList scenes={annotationResult.scenes} currentTime={currentTime} onJumpToTime={handleJumpToTime}
                onEditScene={scene => { setEditingScene(scene); setIsEditorOpen(true); }} onAddScene={() => setIsSetupModalOpen(true)} onDeleteScene={handleDeleteScene} onReviseScene={handleReviseScene}/>
              {!!annotationResult.subtitles?.length && subtitlePanel}
              <details className="aces-details-panel"><summary>View JSON</summary><div className="mt-4"><JsonInspector annotationResult={annotationResult}/></div></details>
            </>}
          </>}
        </>}
      </main>
      <footer className="aces-footer">
        <div className="aces-footer-inner">
          <a href="https://acesintelligence.xyz" className="aces-footer-brand">
            <AcesLogo size={26} wordmark="hide" track="off" animate="none" label="Aces Intelligence" />
            <span>ACES INTELLIGENCE</span>
          </a>
          <span>Video annotation workspace</span>
        </div>
      </footer>

      {previewScene && <SceneDescriptionDialog scene={previewScene} scenes={annotationResult?.scenes || []} onSelectScene={setPreviewScene} isProcessing={isAnalyzing} onClose={() => setPreviewScene(null)} />}

      {/* Pop-up Event & Scene Configurator Modal */}
      <EventSetupModal
        subtitleProvider={subtitleProvider}
        onSubtitleProviderChange={setSubtitleProvider}
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
        initialScenes={configuredScenes}
        onSubmit={({ scenes, globalBackground, audioFile, audioFileName }) => {
          runAgentPipelineOnScenes(scenes, globalBackground, audioFile, audioFileName);
        }}
      />

      {/* Manual Scene Event Editor Modal */}
      <ManualAnnotationEditor
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        initialScene={editingScene}
        currentVideoTime={currentTime}
        onSaveScene={handleSaveScene}
      />

      {/* Model Selection & Free-Tier Quota Fallback Modal */}
      <ModelSelectorModal
        isOpen={isModelModalOpen}
        onClose={() => setIsModelModalOpen(false)}
        selectedModel={selectedModel}
        onSelectModel={handleSelectModel}
        autoFallback={autoFallback}
        onToggleAutoFallback={handleToggleAutoFallback}
        hasGeminiKey={keyStatus.hasGeminiKey}
        hasOpenRouterKey={keyStatus.hasOpenRouterKey}
      />
    </div>
  );
}


