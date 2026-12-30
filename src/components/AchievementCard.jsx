import React from "react";
import {
  Calendar,
  Image as ImageIcon,
  Video,
  FileText,
  Paperclip,
  Sparkles,
} from "lucide-react";
import { formatDate, getCategoryColor } from "../lib/utils";

export default function AchievementCard({ achievement, onClick }) {
  const counts = achievement.fileCounts || {
    photos: 0,
    videos: 0,
    pdfs: 0,
    others: 0,
  };
  const totalFiles =
    counts.photos + counts.videos + counts.pdfs + counts.others;

  return (
    <button
      onClick={onClick}
      className="group glass-panel glass-panel-hover rounded-3xl overflow-hidden text-left flex flex-col w-full hover:-translate-y-1 hover:shadow-2xl hover:shadow-indigo-500/10"
    >
      <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-indigo-950/60 via-slate-900 to-cyan-950/40">
        {achievement.coverUrl ? (
          <img
            src={achievement.coverUrl}
            alt={achievement.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Sparkles className="w-10 h-10 text-indigo-400/30 group-hover:text-indigo-400/50 transition-colors" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-transparent" />

        <span
          className={`absolute top-3.5 left-3.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border backdrop-blur-md ${getCategoryColor(
            achievement.category,
          )}`}
        >
          {achievement.category || "General"}
        </span>

        <span className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/50 text-zinc-200 border border-white/10 backdrop-blur-md flex items-center gap-1">
          <Paperclip className="w-3 h-3 text-cyan-300" />
          {totalFiles}
        </span>
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center gap-1.5 text-xs text-zinc-400 mb-2">
          <Calendar className="w-3.5 h-3.5 text-indigo-400" />
          <span>{formatDate(achievement.dateAchieved)}</span>
        </div>

        <h3 className="text-base font-bold text-white group-hover:text-indigo-200 transition-colors line-clamp-1">
          {achievement.title}
        </h3>

        {achievement.description && (
          <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
            {achievement.description}
          </p>
        )}

        <div className="mt-auto pt-4 flex items-center gap-3 text-[11px] text-zinc-400 border-t border-white/5">
          {counts.photos > 0 && (
            <span className="flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />{" "}
              {counts.photos}
            </span>
          )}
          {counts.videos > 0 && (
            <span className="flex items-center gap-1">
              <Video className="w-3.5 h-3.5 text-violet-400" /> {counts.videos}
            </span>
          )}
          {counts.pdfs > 0 && (
            <span className="flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-amber-400" /> {counts.pdfs}
            </span>
          )}
          {totalFiles === 0 && (
            <span className="text-zinc-500">No files yet</span>
          )}
        </div>
      </div>
    </button>
  );
}
