import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Calendar,
  Tag,
  Trash2,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  File,
  Check,
  Loader2,
  Star,
  Pencil,
  Upload,
  Save,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  collection,
  onSnapshot,
  doc,
  addDoc,
  deleteDoc,
  updateDoc,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { CATEGORIES, getFileCategory } from "../lib/utils";

const TABS = [
  { id: "all", label: "All" },
  { id: "photo", label: "Photos" },
  { id: "video", label: "Videos" },
  { id: "pdf", label: "PDFs" },
  { id: "other", label: "Others" },
];

function uploadToCloudinary(file, folder, onProgress) {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

  if (!cloudName || !uploadPreset) {
    return Promise.reject(
      new Error("Missing Cloudinary env vars in .env.local"),
    );
  }

  return new Promise((resolve, reject) => {
    const url = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
    const xhr = new XMLHttpRequest();
    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);
    formData.append("folder", folder);

    xhr.open("POST", url);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress((event.loaded / event.total) * 100);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        let msg = `Cloudinary upload failed (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.error?.message) msg += `: ${parsed.error.message}`;
        } catch {}
        reject(new Error(`${file.name} -> ${msg}`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(formData);
  });
}

export default function AchievementDetailModal({
  achievement,
  existingCategories,
  onClose,
}) {
  const categoryOptions =
    existingCategories && existingCategories.length > 0
      ? existingCategories
      : CATEGORIES.filter((c) => c !== "All");

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState(null);
  const [activeTab, setActiveTab] = useState("all");
  const [updatingCover, setUpdatingCover] = useState(null);

  // Lightbox state
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const touchStartX = useRef(null);

  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(achievement.title || "");
  const [editDate, setEditDate] = useState(achievement.dateAchieved || "");
  const [editCategory, setEditCategory] = useState(achievement.category || "");
  const [editDescription, setEditDescription] = useState(
    achievement.description || "",
  );
  const [savingEdit, setSavingEdit] = useState(false);

  const fileInputRef = useRef(null);
  const [uploadingMore, setUploadingMore] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  useEffect(() => {
    setEditTitle(achievement.title || "");
    setEditDate(achievement.dateAchieved || "");
    setEditCategory(achievement.category || "");
    setEditDescription(achievement.description || "");
  }, [achievement]);

  useEffect(() => {
    if (!achievement?.id) return;
    const q = query(
      collection(db, "achievements", achievement.id, "files"),
      orderBy("uploadedAt", "asc"),
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        setFiles(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Failed to load files:", err);
        setLoading(false);
      },
    );

    return () => unsub();
  }, [achievement?.id]);

  const photos = files.filter((f) => f.category === "photo");
  const videos = files.filter((f) => f.category === "video");
  const pdfs = files.filter((f) => f.category === "pdf");
  const others = files.filter(
    (f) =>
      f.category !== "photo" && f.category !== "video" && f.category !== "pdf",
  );

  // Keyboard navigation for Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight")
        setLightboxIndex((i) => (i + 1) % photos.length);
      if (e.key === "ArrowLeft")
        setLightboxIndex((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxIndex, photos.length]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || photos.length <= 1) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) setLightboxIndex((i) => (i + 1) % photos.length);
      else setLightboxIndex((i) => (i - 1 + photos.length) % photos.length);
    }
    touchStartX.current = null;
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, "achievements", achievement.id), {
        title: editTitle.trim(),
        dateAchieved: editDate,
        category: editCategory.trim() || "Personal",
        description: editDescription.trim(),
      });
      setIsEditing(false);
    } catch (err) {
      alert("Failed to save changes: " + err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddFiles = async (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    setUploadingMore(true);
    const skipped = [];

    const currentCounts = {
      photos: photos.length,
      videos: videos.length,
      pdfs: pdfs.length,
      others: others.length,
    };

    let currentCover = achievement.coverUrl || null;

    for (let i = 0; i < selected.length; i++) {
      const file = selected[i];
      setUploadStatus(`Uploading ${i + 1}/${selected.length}: ${file.name}`);

      try {
        const result = await uploadToCloudinary(
          file,
          `achievements/${achievement.id}`,
        );
        const storageUrl = result.secure_url;
        const fileCategory = getFileCategory(file.type, file.name);

        if (fileCategory === "photo") {
          currentCounts.photos += 1;
          if (!currentCover) currentCover = storageUrl;
        } else if (fileCategory === "video") {
          currentCounts.videos += 1;
        } else if (fileCategory === "pdf") {
          currentCounts.pdfs += 1;
        } else {
          currentCounts.others += 1;
        }

        await addDoc(collection(db, "achievements", achievement.id, "files"), {
          name: file.name,
          type: file.type || "application/octet-stream",
          category: fileCategory,
          size: file.size,
          storagePath: result.public_id,
          storageUrl,
          uploadedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, "achievements", achievement.id), {
          fileCounts: { ...currentCounts },
          ...(currentCover ? { coverUrl: currentCover } : {}),
        });
      } catch (err) {
        console.warn(`Skipping ${file.name}:`, err.message);
        skipped.push(file.name);
      }
    }

    setUploadingMore(false);
    setUploadStatus("");
    if (fileInputRef.current) fileInputRef.current.value = "";

    if (skipped.length > 0) {
      alert(
        `Finished! Skipped ${skipped.length} unsupported/failed file(s):\n- ${skipped.join("\n- ")}`,
      );
    }
  };

  // Delete an individual file & auto-update fileCounts (+ coverUrl if needed)
  const handleDeleteFile = async (e, fileObj) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Remove "${fileObj.name}" from this achievement?`))
      return;

    setDeletingFileId(fileObj.id);
    try {
      await deleteDoc(
        doc(db, "achievements", achievement.id, "files", fileObj.id),
      );

      const remaining = files.filter((f) => f.id !== fileObj.id);
      const newCounts = {
        photos: remaining.filter((f) => f.category === "photo").length,
        videos: remaining.filter((f) => f.category === "video").length,
        pdfs: remaining.filter((f) => f.category === "pdf").length,
        others: remaining.filter(
          (f) =>
            f.category !== "photo" &&
            f.category !== "video" &&
            f.category !== "pdf",
        ).length,
      };

      const updates = { fileCounts: newCounts };
      if (achievement.coverUrl === fileObj.storageUrl) {
        const nextPhoto = remaining.find((f) => f.category === "photo");
        updates.coverUrl = nextPhoto ? nextPhoto.storageUrl : null;
      }

      await updateDoc(doc(db, "achievements", achievement.id), updates);
    } catch (err) {
      alert("Failed to remove file: " + err.message);
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleSetCover = async (url, fileId) => {
    setUpdatingCover(fileId);
    try {
      await updateDoc(doc(db, "achievements", achievement.id), {
        coverUrl: url,
      });
    } catch (err) {
      alert("Failed to update display image: " + err.message);
    } finally {
      setUpdatingCover(null);
    }
  };

  const handleDeleteAchievement = async () => {
    if (
      !window.confirm(`Delete "${achievement.title}" and all its record links?`)
    ) {
      return;
    }
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "achievements", achievement.id));
      onClose();
    } catch (err) {
      console.error("Failed to delete achievement:", err);
      alert("Error deleting: " + err.message);
      setDeleting(false);
    }
  };

  const tabCounts = {
    all: files.length,
    photo: photos.length,
    video: videos.length,
    pdf: pdfs.length,
    other: others.length,
  };

  const showPhotos =
    (activeTab === "all" || activeTab === "photo") && photos.length > 0;
  const showVideos =
    (activeTab === "all" || activeTab === "video") && videos.length > 0;
  const showPdfs =
    (activeTab === "all" || activeTab === "pdf") && pdfs.length > 0;
  const showOthers =
    (activeTab === "all" || activeTab === "other") && others.length > 0;
  const nothingInTab = !showPhotos && !showVideos && !showPdfs && !showOthers;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl relative">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleAddFiles}
        />

        <div className="flex items-start justify-between gap-4 p-6 pb-4 border-b border-white/10">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-medium border border-indigo-400/20">
                <Tag className="w-3 h-3" />
                {achievement.category || "Personal"}
              </span>
              {achievement.dateAchieved && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-zinc-400 text-xs">
                  <Calendar className="w-3 h-3" />
                  {achievement.dateAchieved.split("-").reverse().join("/")}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-white truncate">
              {achievement.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={uploadingMore}
              onClick={() => fileInputRef.current?.click()}
              title="Add more files"
              className="px-3 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 hover:text-white border border-indigo-500/30 text-xs font-medium transition flex items-center gap-1.5 disabled:opacity-50"
            >
              {uploadingMore ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Add Files</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              title="Edit details"
              className={`p-2 rounded-xl transition ${
                isEditing
                  ? "bg-indigo-600 text-white"
                  : "bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white"
              }`}
            >
              <Pencil className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleDeleteAchievement}
              disabled={deleting}
              title="Delete achievement"
              className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition disabled:opacity-50"
            >
              {deleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {uploadingMore && (
          <div className="px-6 py-2.5 bg-indigo-600/20 border-b border-indigo-500/30 flex items-center gap-2 text-xs text-indigo-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">{uploadStatus}</span>
          </div>
        )}

        {isEditing && (
          <form
            onSubmit={handleSaveEdit}
            className="p-6 border-b border-white/10 bg-zinc-950/60 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="glass-input"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Date Achieved
                </label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="glass-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Category (pick or type your own)
              </label>
              <input
                type="text"
                list="edit-category-options"
                required
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                placeholder="e.g., Hackathons, Sports..."
                className="glass-input"
              />
              <datalist id="edit-category-options">
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Description / Notes
              </label>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="glass-input resize-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-zinc-300 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editTitle.trim()}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingEdit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Save Changes
              </button>
            </div>
          </form>
        )}

        {!loading && files.length > 0 && (
          <div className="px-6 py-3 border-b border-white/10 bg-zinc-950/40 flex items-center gap-2 overflow-x-auto">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition flex items-center gap-1.5 border ${
                    isActive
                      ? "bg-indigo-600 text-white border-indigo-500 shadow shadow-indigo-600/30"
                      : "bg-white/5 text-zinc-400 border-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-white/10 text-zinc-400"
                    }`}
                  >
                    {tabCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="p-6 overflow-y-auto space-y-6">
          {achievement.description && !isEditing && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
              <p className="text-sm text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {achievement.description}
              </p>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-zinc-400 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Loading attachments...
            </div>
          ) : files.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-8">
              No files attached yet. Click <strong>Add Files</strong> above to
              upload some!
            </p>
          ) : nothingInTab ? (
            <p className="text-sm text-zinc-500 text-center py-8">
              No files in this category.
            </p>
          ) : (
            <>
              {showPhotos && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                    <ImageIcon className="w-4 h-4 text-cyan-400" />
                    Photos ({photos.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {photos.map((photo, idx) => {
                      const isCover = achievement.coverUrl === photo.storageUrl;
                      const isUpdating = updatingCover === photo.id;
                      const isRemoving = deletingFileId === photo.id;
                      return (
                        <div
                          key={photo.id}
                          className={`relative rounded-xl overflow-hidden border bg-zinc-900 flex flex-col ${
                            isCover
                              ? "border-indigo-500 ring-2 ring-indigo-500/30"
                              : "border-white/10"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isRemoving}
                            onClick={(e) => handleDeleteFile(e, photo)}
                            title="Delete photo"
                            className="absolute top-1.5 right-1.5 z-10 p-1.5 rounded-lg bg-black/70 hover:bg-red-600 text-zinc-200 hover:text-white transition"
                          >
                            {isRemoving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setLightboxIndex(idx)}
                            className="block aspect-square overflow-hidden bg-black w-full"
                          >
                            <img
                              src={photo.storageUrl}
                              alt={photo.name}
                              className="w-full h-full object-cover hover:scale-105 transition duration-300"
                            />
                          </button>

                          <button
                            type="button"
                            disabled={isCover || isUpdating}
                            onClick={() =>
                              handleSetCover(photo.storageUrl, photo.id)
                            }
                            className={`w-full py-2 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                              isCover
                                ? "bg-indigo-600 text-white cursor-default"
                                : "bg-white/5 hover:bg-indigo-600 text-zinc-200 hover:text-white"
                            }`}
                          >
                            {isUpdating ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : isCover ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Star className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isCover ? "Display Image" : "Set as Display"}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showVideos && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                    <Film className="w-4 h-4 text-purple-400" />
                    Videos ({videos.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {videos.map((vid) => (
                      <div
                        key={vid.id}
                        className="rounded-xl overflow-hidden border border-white/10 bg-zinc-900"
                      >
                        <video
                          src={vid.storageUrl}
                          controls
                          className="w-full max-h-64 bg-black"
                        />
                        <div className="p-2.5 flex items-center justify-between gap-2 text-xs text-zinc-300">
                          <span className="truncate">{vid.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={vid.storageUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-indigo-400 hover:text-indigo-300"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                            <button
                              type="button"
                              disabled={deletingFileId === vid.id}
                              onClick={(e) => handleDeleteFile(e, vid)}
                              title="Delete video"
                              className="text-red-400 hover:text-red-300 disabled:opacity-50"
                            >
                              {deletingFileId === vid.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showPdfs && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                    <FileText className="w-4 h-4 text-amber-400" />
                    PDFs ({pdfs.length})
                  </h3>
                  <div className="space-y-2">
                    {pdfs.map((docItem) => (
                      <div
                        key={docItem.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition gap-3"
                      >
                        <a
                          href={docItem.storageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 min-w-0 flex-1"
                        >
                          <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                          <span className="text-sm text-zinc-200 truncate">
                            {docItem.name}
                          </span>
                        </a>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={docItem.storageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-zinc-400 hover:text-white"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            disabled={deletingFileId === docItem.id}
                            onClick={(e) => handleDeleteFile(e, docItem)}
                            title="Delete PDF"
                            className="p-1 text-red-400 hover:text-red-300 disabled:opacity-50"
                          >
                            {deletingFileId === docItem.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showOthers && (
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-3">
                    <File className="w-4 h-4 text-zinc-400" />
                    Others ({others.length})
                  </h3>
                  <div className="space-y-2">
                    {others.map((docItem) => (
                      <div
                        key={docItem.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition gap-3"
                      >
                        <a
                          href={docItem.storageUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 min-w-0 flex-1"
                        >
                          <File className="w-5 h-5 text-zinc-400 shrink-0" />
                          <span className="text-sm text-zinc-200 truncate">
                            {docItem.name}
                          </span>
                        </a>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={docItem.storageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-zinc-400 hover:text-white"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            disabled={deletingFileId === docItem.id}
                            onClick={(e) => handleDeleteFile(e, docItem)}
                            title="Delete file"
                            className="p-1 text-red-400 hover:text-red-300 disabled:opacity-50"
                          >
                            {deletingFileId === docItem.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxIndex !== null && photos[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-6 h-6" />
          </button>

          <a
            href={photos[lightboxIndex].storageUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 left-4 px-3 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open Original
          </a>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex(
                    (i) => (i - 1 + photos.length) % photos.length,
                  );
                }}
                className="absolute left-3 sm:left-6 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIndex((i) => (i + 1) % photos.length);
                }}
                className="absolute right-3 sm:right-6 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={photos[lightboxIndex].storageUrl}
            alt={photos[lightboxIndex].name}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
          />

          <div className="absolute bottom-4 inset-x-0 text-center text-xs text-zinc-300 px-4 truncate">
            {photos[lightboxIndex].name} ({lightboxIndex + 1} / {photos.length})
          </div>
        </div>
      )}
    </div>
  );
}
