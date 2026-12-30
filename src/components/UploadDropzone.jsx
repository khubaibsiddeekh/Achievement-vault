import React, { useRef, useState } from "react";
import { UploadCloud, FolderUp, CheckCircle2, FileText, X } from "lucide-react";
import { formatBytes } from "../lib/utils";

export default function UploadDropzone({ onFilesSelected, uploads = [] }) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => setIsDragging(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onFilesSelected(files);
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) onFilesSelected(files);
    e.target.value = "";
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
          isDragging
            ? "border-indigo-400 bg-indigo-500/10"
            : "border-white/15 bg-black/20 hover:border-white/25 hover:bg-white/[0.03]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,.pdf,.doc,.docx,.zip"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          webkitdirectory=""
          directory=""
          multiple
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center">
            <UploadCloud className="w-5 h-5 text-indigo-300" />
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-200">
              Drag & drop photos, videos, PDFs, or certificates
            </p>
            <p className="text-xs text-zinc-500 mt-0.5">
              On mobile, opens Photo Gallery, Camera & File Manager
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-indigo-600/90 hover:bg-indigo-500 text-xs font-medium text-white transition-all shadow-md shadow-indigo-600/20"
            >
              Browse Files / Gallery
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition-all flex items-center gap-1.5"
            >
              <FolderUp className="w-3.5 h-3.5 text-cyan-300" />
              Import Folder
            </button>
          </div>
        </div>
      </div>

      {uploads.length > 0 && (
        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {uploads.map((u) => (
            <div
              key={u.id}
              className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center gap-3"
            >
              {u.progress >= 100 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <FileText className="w-4 h-4 text-indigo-300 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-200 truncate font-medium">
                    {u.name}
                  </span>
                  <span className="text-zinc-400 ml-2 shrink-0">
                    {u.size ? `${formatBytes(u.size)} · ` : ""}
                    {Math.round(u.progress)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      u.progress >= 100
                        ? "bg-emerald-400"
                        : "bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400"
                    }`}
                    style={{ width: `${u.progress}%` }}
                  />
                </div>
              </div>
              {u.error && (
                <X className="w-4 h-4 text-rose-400 shrink-0" title={u.error} />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
