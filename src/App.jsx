import React, { useState, useEffect, useMemo } from "react";
import {
  Plus,
  Search,
  Sparkles,
  Calendar,
  Image as ImageIcon,
  Film,
  FileText,
  Paperclip,
  Loader2,
  Pin,
  ArrowUpDown,
  Share2,
  Copy,
  Check,
  X,
  FolderOpen,
  Award,
} from "lucide-react";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db } from "./lib/firebase";
import { CATEGORIES } from "./lib/utils";
import CreateAchievementModal from "./components/CreateAchievementModal";
import AchievementDetailModal from "./components/AchievementDetailModal";

export default function App() {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "oldest" | "dateAchieved"
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState(null);

  // Portfolio Export modal state
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportSelectedIds, setExportSelectedIds] = useState([]);
  const [copiedExport, setCopiedExport] = useState(false);

  useEffect(() => {
    const q = query(
      collection(db, "achievements"),
      orderBy("createdAt", "desc"),
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        setAchievements(
          snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...docSnap.data(),
          })),
        );
        setLoading(false);
      },
      (err) => {
        console.error("Firestore listener error:", err);
        setLoading(false);
      },
    );

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!selectedAchievement) return;
    const updated = achievements.find((a) => a.id === selectedAchievement.id);
    if (updated) {
      setSelectedAchievement(updated);
    } else {
      setSelectedAchievement(null);
    }
  }, [achievements]);

  const allCategories = useMemo(() => {
    const set = new Set(CATEGORIES);
    achievements.forEach((item) => {
      if (item.category && item.category.trim()) {
        set.add(item.category.trim());
      }
    });
    return Array.from(set);
  }, [achievements]);

  // Stats Bar calculations
  const stats = useMemo(() => {
    let totalFiles = 0;
    let pinnedCount = 0;
    achievements.forEach((item) => {
      const c = item.fileCounts || {};
      totalFiles +=
        (c.photos || 0) + (c.videos || 0) + (c.pdfs || 0) + (c.others || 0);
      if (item.pinned) pinnedCount += 1;
    });
    return {
      totalAchievements: achievements.length,
      totalFiles,
      totalCategories: Math.max(0, allCategories.length - 1), // exclude "All"
      pinnedCount,
    };
  }, [achievements, allCategories]);

  // Filter + Sort (Pinned always on top)
  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const list = achievements.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category === activeCategory;
      const matchesSearch =
        !q ||
        item.title?.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.category?.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });

    return list.sort((a, b) => {
      // Pinned items always come first
      const aPin = a.pinned ? 1 : 0;
      const bPin = b.pinned ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      if (sortBy === "dateAchieved") {
        const da = a.dateAchieved || "";
        const dbDate = b.dateAchieved || "";
        return dbDate.localeCompare(da);
      }
      if (sortBy === "oldest") {
        const ta = a.createdAt?.seconds || 0;
        const tb = b.createdAt?.seconds || 0;
        return ta - tb;
      }
      // default: newest
      const ta = a.createdAt?.seconds || 0;
      const tb = b.createdAt?.seconds || 0;
      return tb - ta;
    });
  }, [achievements, activeCategory, searchQuery, sortBy]);

  // Toggle Pin / Star Favorite
  const handleTogglePin = async (e, item) => {
    e.stopPropagation();
    try {
      await updateDoc(doc(db, "achievements", item.id), {
        pinned: !item.pinned,
      });
    } catch (err) {
      alert("Failed to update pin: " + err.message);
    }
  };

  // Format yyyy-mm-dd -> dd/mm/yyyy
  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const parts = dateStr.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  // Open Portfolio Export Modal
  const openExportModal = () => {
    setExportSelectedIds(filtered.map((a) => a.id));
    setCopiedExport(false);
    setShowExportModal(true);
  };

  const toggleExportItem = (id) => {
    setExportSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
    setCopiedExport(false);
  };

  const exportText = useMemo(() => {
    const selected = achievements.filter((a) =>
      exportSelectedIds.includes(a.id),
    );
    if (selected.length === 0) return "No achievements selected.";
    const lines = ["ACHIEVEMENT PORTFOLIO SUMMARY", "=".repeat(32), ""];
    selected.forEach((a, idx) => {
      lines.push(`${idx + 1}. ${a.title}`);
      lines.push(
        `   Category: ${a.category || "Personal"}${a.dateAchieved ? ` | Date: ${formatDate(a.dateAchieved)}` : ""}`,
      );
      if (a.description) {
        lines.push(`   Notes: ${a.description.replace(/\n/g, " ")}`);
      }
      lines.push("");
    });
    return lines.join("\n").trim();
  }, [achievements, exportSelectedIds]);

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      setCopiedExport(true);
      setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      alert("Could not copy automatically. Please select and copy the text.");
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#09090b] text-zinc-100 pb-16">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090b]/80 backdrop-blur-xl">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Achievement Vault Logo"
                className="w-full h-full object-cover rounded-xl"
              />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold text-white leading-tight truncate">
                Achievement Vault
              </h1>
              <p className="text-[11px] sm:text-xs text-zinc-400 hidden sm:block">
                Personal archive & milestones
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {achievements.length > 0 && (
              <button
                type="button"
                onClick={openExportModal}
                title="Export Portfolio Summary"
                className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm font-medium text-zinc-200 transition flex items-center gap-2"
              >
                <Share2 className="w-4 h-4 text-indigo-300" />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs sm:text-sm font-medium text-white transition flex items-center gap-2 shadow-lg shadow-indigo-600/25"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">New Achievement</span>
              <span className="sm:hidden">New</span>
            </button>
          </div>
        </div>
      </header>

      <main className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 sm:pt-8 space-y-5">
        {/* Compact Stats & Sort Bar */}
        {!loading && achievements.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs sm:text-sm">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-indigo-400" />
                <span className="text-zinc-400">Achievements:</span>
                <span className="font-semibold text-white">
                  {stats.totalAchievements}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-cyan-400" />
                <span className="text-zinc-400">Files:</span>
                <span className="font-semibold text-white">
                  {stats.totalFiles}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-amber-400" />
                <span className="text-zinc-400">Categories:</span>
                <span className="font-semibold text-white">
                  {stats.totalCategories}
                </span>
              </div>
              {stats.pinnedCount > 0 && (
                <div className="flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                  <span className="font-semibold text-yellow-300">
                    {stats.pinnedCount} pinned
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-zinc-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs sm:text-sm text-zinc-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="newest">Sort: Newest Added</option>
                <option value="oldest">Sort: Oldest Added</option>
                <option value="dateAchieved">Sort: Date Achieved</option>
              </select>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search achievements, notes..."
              style={{ paddingLeft: "2.75rem" }}
              className="glass-input w-full sm:py-3 sm:text-base"
            />
          </div>
        </div>

        {/* Category Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {allCategories.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition border ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-white/5 text-zinc-400 border-white/10 hover:bg-white/10 hover:text-white"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-24 text-zinc-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            Loading your vault...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 rounded-3xl border border-dashed border-white/10 bg-white/[0.02]">
            <Sparkles className="w-8 h-8 text-indigo-400/60 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-white mb-1">
              No achievements found
            </h3>
            <p className="text-sm text-zinc-500 mb-5">
              {achievements.length === 0
                ? "Start building your vault by adding your first achievement."
                : "Try adjusting your search or category filter."}
            </p>
            {achievements.length === 0 && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Achievement
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 lg:gap-6">
            {filtered.map((item) => {
              const counts = item.fileCounts || {};
              const totalFiles =
                (counts.photos || 0) +
                (counts.videos || 0) +
                (counts.pdfs || 0) +
                (counts.others || 0);

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedAchievement(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      setSelectedAchievement(item);
                  }}
                  className={`group cursor-pointer text-left rounded-3xl overflow-hidden bg-zinc-900/70 border transition shadow-xl flex flex-col ${
                    item.pinned
                      ? "border-yellow-500/40 ring-1 ring-yellow-500/20"
                      : "border-white/10 hover:border-indigo-500/50"
                  }`}
                >
                  <div className="relative h-48 sm:h-52 w-full bg-zinc-950 overflow-hidden">
                    {item.coverUrl ? (
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-950/60 to-zinc-900">
                        <Sparkles className="w-8 h-8 text-indigo-400/40" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-transparent to-transparent" />

                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-indigo-500/80 backdrop-blur-md text-[11px] font-medium text-white">
                      {item.category || "General"}
                    </span>

                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleTogglePin(e, item)}
                        title={item.pinned ? "Unpin" : "Pin to top"}
                        className={`p-1.5 rounded-full backdrop-blur-md transition ${
                          item.pinned
                            ? "bg-yellow-500/90 text-zinc-950"
                            : "bg-black/60 text-zinc-300 hover:bg-black/80 hover:text-yellow-300"
                        }`}
                      >
                        <Pin
                          className={`w-3.5 h-3.5 ${item.pinned ? "fill-zinc-950" : ""}`}
                        />
                      </button>

                      {totalFiles > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" />
                          {totalFiles}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 flex-1 flex flex-col gap-2">
                    {item.dateAchieved && (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{formatDate(item.dateAchieved)}</span>
                      </div>
                    )}

                    <h3 className="text-base sm:text-lg font-bold text-white line-clamp-1 group-hover:text-indigo-300 transition">
                      {item.title}
                    </h3>

                    {totalFiles > 0 && (
                      <div className="flex items-center gap-3 pt-1 text-xs text-zinc-400 mt-auto">
                        {counts.photos > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                            {counts.photos}
                          </span>
                        )}
                        {counts.videos > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Film className="w-3.5 h-3.5 text-purple-400" />
                            {counts.videos}
                          </span>
                        )}
                        {counts.pdfs > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5 text-amber-400" />
                            {counts.pdfs}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {showCreateModal && (
        <CreateAchievementModal
          existingCategories={allCategories.filter((c) => c !== "All")}
          onClose={() => setShowCreateModal(false)}
        />
      )}

      {selectedAchievement && (
        <AchievementDetailModal
          achievement={selectedAchievement}
          existingCategories={allCategories.filter((c) => c !== "All")}
          onClose={() => setSelectedAchievement(null)}
        />
      )}

      {/* Portfolio Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-panel rounded-3xl w-full max-w-2xl p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-indigo-400" />
                  Export Portfolio Summary
                </h2>
                <p className="text-xs text-zinc-400">
                  Select achievements to copy a clean text summary for resumes,
                  LinkedIn, or submissions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {achievements.map((a) => {
                const checked = exportSelectedIds.includes(a.id);
                return (
                  <label
                    key={a.id}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition ${
                      checked
                        ? "bg-indigo-500/15 border-indigo-500/40 text-white"
                        : "bg-white/5 border-white/10 text-zinc-400 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExportItem(a.id)}
                        className="accent-indigo-500 w-4 h-4 shrink-0"
                      />
                      <span className="text-xs sm:text-sm truncate font-medium">
                        {a.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400 shrink-0">
                      {a.category}
                    </span>
                  </label>
                );
              })}
            </div>

            <textarea
              readOnly
              rows={8}
              value={exportText}
              className="w-full rounded-2xl bg-zinc-950/90 border border-white/10 p-3.5 text-xs font-mono text-zinc-200 focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs sm:text-sm text-zinc-300"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleCopyExport}
                disabled={exportSelectedIds.length === 0}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs sm:text-sm font-medium text-white flex items-center gap-2 disabled:opacity-50"
              >
                {copiedExport ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedExport ? "Copied!" : "Copy Summary"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
