import React, { useState, useEffect } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  ZoomIn,
  ZoomOut,
  FileText,
} from "lucide-react";
import { formatBytes } from "../lib/utils";

export default function MediaLightbox({
  files,
  currentIndex,
  onClose,
  onNavigate,
}) {
  const [zoom, setZoom] = useState(1);
  const file = files[currentIndex];

  useEffect(() => {
    setZoom(1);
  }, [currentIndex]);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && currentIndex < files.length - 1)
        onNavigate(currentIndex + 1);
      if (e.key === "ArrowLeft" && currentIndex > 0)
        onNavigate(currentIndex - 1);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [currentIndex, files.length, onClose, onNavigate]);

  if (!file) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-2xl flex flex-col">
      <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/10">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white truncate">{file.name}</p>
          <p className="text-xs text-zinc-400">
            {currentIndex + 1} of {files.length} · {formatBytes(file.size)}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {file.category === "photo" && (
            <>
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 transition"
                title="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 transition"
                title="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </>
          )}
          <a
            href={file.storageUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={file.name}
            className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition"
            title="Download file"
          >
            <Download className="w-4 h-4" />
          </a>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-zinc-200 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden">
        {currentIndex > 0 && (
          <button
            onClick={() => onNavigate(currentIndex - 1)}
            className="absolute left-3 sm:left-6 z-10 p-3 rounded-full bg-black/60 hover:bg-white/15 border border-white/10 text-white backdrop-blur-md transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {file.category === "photo" && (
          <img
            src={file.storageUrl}
            alt={file.name}
            style={{ transform: `scale(${zoom})` }}
            className="max-h-full max-w-full object-contain rounded-lg transition-transform duration-200 select-none"
          />
        )}

        {file.category === "video" && (
          <video
            src={file.storageUrl}
            controls
            autoPlay
            className="max-h-full max-w-full rounded-xl shadow-2xl border border-white/10 bg-black"
          />
        )}

        {file.category === "pdf" && (
          <iframe
            src={file.storageUrl}
            title={file.name}
            className="w-full h-full max-w-5xl rounded-2xl border border-white/10 bg-zinc-900"
          />
        )}

        {file.category === "other" && (
          <div className="glass-panel rounded-3xl p-8 text-center max-w-sm">
            <FileText className="w-12 h-12 text-indigo-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-white break-all">
              {file.name}
            </p>
            <p className="text-xs text-zinc-400 mt-1 mb-5">
              {formatBytes(file.size)}
            </p>
            <a
              href={file.storageUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={file.name}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
            >
              <Download className="w-4 h-4" />
              Download File
            </a>
          </div>
        )}

        {currentIndex < files.length - 1 && (
          <button
            onClick={() => onNavigate(currentIndex + 1)}
            className="absolute right-3 sm:right-6 z-10 p-3 rounded-full bg-black/60 hover:bg-white/15 border border-white/10 text-white backdrop-blur-md transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
