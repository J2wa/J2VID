import React from 'react';
import { ArrowLeft, Download, FileText, Code2, ChevronDown } from 'lucide-react';
import { VideoAnnotationResult } from '../types';
import { downloadFile, generateSrtContent, generateVttContent } from '../utils/exportUtils';
import { AVAILABLE_MODELS } from '../data/models';

interface HeaderProps {
  currentTitle: string;
  onRunAgentAnalysis: () => void;
  isAnalyzing: boolean;
  annotationResult: VideoAnnotationResult | null;
  activeTab: 'annotations' | 'timeline' | 'json' | 'workflow';
  setActiveTab: (tab: 'annotations' | 'timeline' | 'json' | 'workflow') => void;
  onResetVideo?: () => void;
  hasVideo: boolean;
  selectedModel?: string;
  onOpenModelSelector?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTitle,
  isAnalyzing,
  annotationResult,
  onResetVideo,
  hasVideo,
  selectedModel = 'gemini-3.8-flash',
}) => {
  void AVAILABLE_MODELS.find(m => m.id === selectedModel);
  const handleDownloadJson = () => {
    if (!annotationResult) return;
    const jsonStr = JSON.stringify(annotationResult, null, 2);
    downloadFile(jsonStr, 'annotations.json', 'application/json');
  };

  const handleDownloadSrt = () => {
    if (!annotationResult?.subtitles) return;
    const srt = generateSrtContent(annotationResult.subtitles);
    downloadFile(srt, 'subtitles.srt', 'text/plain');
  };

  const handleDownloadVtt = () => {
    if (!annotationResult?.subtitles) return;
    const vtt = generateVttContent(annotationResult.subtitles);
    downloadFile(vtt, 'subtitles.vtt', 'text/vtt');
  };

  if (!hasVideo) return null;

  return (
    <header className="aces-header">
      <div className="aces-header-inner">
        <div className="aces-header-breadcrumb">
          <button className="aces-nav-button" disabled={isAnalyzing} onClick={onResetVideo}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Home</span>
          </button>
          <span className="aces-header-divider" aria-hidden="true" />
          <span className="aces-header-mode">{currentTitle}</span>
        </div>

        <nav className="flex flex-wrap gap-3 items-center" aria-label="Workspace">
          {annotationResult && !isAnalyzing && (
            <details className="relative">
              <summary className="aces-nav-button cursor-pointer">
                <Download size={14} aria-hidden="true" />
                <span>Export</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <div className="aces-export">
                <button onClick={handleDownloadJson}>
                  <Code2 size={14} aria-hidden="true" />
                  <span>Download JSON</span>
                </button>
                {!!annotationResult.subtitles?.length && (
                  <>
                    <button onClick={handleDownloadSrt}>
                      <FileText size={14} aria-hidden="true" />
                      <span>Download SRT</span>
                    </button>
                    <button onClick={handleDownloadVtt}>
                      <FileText size={14} aria-hidden="true" />
                      <span>Download VTT</span>
                    </button>
                  </>
                )}
              </div>
            </details>
          )}
        </nav>
      </div>
    </header>
  );
};


