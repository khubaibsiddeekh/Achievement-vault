import React, { useState, useEffect } from "react";
import { X, Loader2, Sparkles, Check, Image as ImageIcon } from "lucide-react";
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { CATEGORIES, getFileCategory } from "../lib/utils";
import UploadDropzone from "./UploadDropzone";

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
        console.error(
          "Cloudinary upload error for",
          file.name,
          xhr.responseText,
        );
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

export default function CreateAchievementModal({
  onClose,
  existingCategories,
}) {
  const categoryOptions =
    existingCategories && existingCategories.length > 0
      ? existingCategories
      : CATEGORIES.filter((c) => c !== "All");

  const [title, setTitle] = useState("");
  const [dateAchieved, setDateAchieved] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [category, setCategory] = useState(categoryOptions[0] || "Hackathons");
  const [description, setDescription] = useState("");
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [saving, setSaving] = useState(false);

  const [coverIndex, setCoverIndex] = useState(null);
  const [imagePreviews, setImagePreviews] = useState([]);

  useEffect(() => {
    const previews = pendingFiles
      .map((file, idx) => {
        if (getFileCategory(file.type, file.name) === "photo") {
          return { idx, name: file.name, url: URL.createObjectURL(file) };
        }
        return null;
      })
      .filter(Boolean);

    setImagePreviews(previews);

    if (coverIndex === null && previews.length > 0) {
      setCoverIndex(previews[0].idx);
    }

    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [pendingFiles]);

  const handleFilesSelected = (files) => {
    setPendingFiles((prev) => [...prev, ...files]);
    setUploads((prev) => [
      ...prev,
      ...files.map((f, i) => ({
        id: `${Date.now()}-${i}-${f.name}`,
        name: f.name,
        size: f.size,
        progress: 0,
      })),
    ]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);

    const skippedFiles = [];
    const finalCategory = category.trim() || "Personal";

    try {
      const counts = { photos: 0, videos: 0, pdfs: 0, others: 0 };

      const docRef = await addDoc(collection(db, "achievements"), {
        title: title.trim(),
        dateAchieved,
        category: finalCategory,
        description: description.trim(),
        coverUrl: null,
        fileCounts: counts,
        createdAt: serverTimestamp(),
      });

      let chosenCoverUrl = null;
      let firstImageUrl = null;

      for (let idx = 0; idx < pendingFiles.length; idx++) {
        const file = pendingFiles[idx];
        const uploadId = uploads[idx]?.id;
        const folder = `achievements/${docRef.id}`;

        try {
          const result = await uploadToCloudinary(file, folder, (progress) => {
            setUploads((prev) =>
              prev.map((u) => (u.id === uploadId ? { ...u, progress } : u)),
            );
          });

          const storageUrl = result.secure_url;
          const fileCategory = getFileCategory(file.type, file.name);

          if (fileCategory === "photo") {
            counts.photos += 1;
            if (!firstImageUrl) firstImageUrl = storageUrl;
            if (idx === coverIndex) chosenCoverUrl = storageUrl;
          } else if (fileCategory === "video") {
            counts.videos += 1;
          } else if (fileCategory === "pdf") {
            counts.pdfs += 1;
          } else {
            counts.others += 1;
          }

          await addDoc(collection(db, "achievements", docRef.id, "files"), {
            name: file.name,
            type: file.type || "application/octet-stream",
            category: fileCategory,
            size: file.size,
            storagePath: result.public_id,
            storageUrl,
            uploadedAt: serverTimestamp(),
          });

          const currentCover = chosenCoverUrl || firstImageUrl;
          await updateDoc(doc(db, "achievements", docRef.id), {
            fileCounts: { ...counts },
            ...(currentCover ? { coverUrl: currentCover } : {}),
          });
        } catch (err) {
          console.warn(`Skipping ${file.name}:`, err.message);
          skippedFiles.push(file.name);
          setUploads((prev) =>
            prev.map((u) =>
              u.id === uploadId ? { ...u, error: err.message } : u,
            ),
          );
          continue;
        }
      }

      if (skippedFiles.length > 0) {
        alert(
          `Achievement saved! Skipped ${skippedFiles.length} unsupported/failed file(s):\n- ${skippedFiles.join("\n- ")}`,
        );
      }

      onClose();
    } catch (err) {
      console.error("Failed to create achievement:", err);
      alert("Error: " + err.message);
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-panel rounded-3xl w-full max-w-2xl p-6 sm:p-8 shadow-2xl my-8 relative">
        <button
          onClick={onClose}
          disabled={saving}
          className="absolute top-5 right-5 p-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-indigo-300" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">New Achievement</h2>
            <p className="text-xs text-zinc-400">
              Group certificates, photos, videos & notes together
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Hackmitten 3.0"
              className="glass-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Date Achieved
              </label>
              <input
                type="date"
                required
                value={dateAchieved}
                onChange={(e) => setDateAchieved(e.target.value)}
                className="glass-input"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Category (pick or type your own)
              </label>
              <input
                type="text"
                list="create-category-options"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Sports, Hackathons..."
                className="glass-input"
              />
              <datalist id="create-category-options">
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Description / Notes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What did you accomplish? Add context, links, or reflections..."
              className="glass-input resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Attachments ({pendingFiles.length} queued)
            </label>
            <UploadDropzone
              onFilesSelected={handleFilesSelected}
              uploads={uploads}
            />
          </div>

          {imagePreviews.length > 0 && (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 mb-2">
                <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                Select Display / Cover Image
              </label>
              <div className="flex gap-2.5 overflow-x-auto pb-2">
                {imagePreviews.map((img) => {
                  const isSelected = coverIndex === img.idx;
                  return (
                    <button
                      key={img.idx}
                      type="button"
                      disabled={saving}
                      onClick={() => setCoverIndex(img.idx)}
                      title={img.name}
                      className={`relative shrink-0 w-20 h-20 rounded-xl overflow-hidden border-2 transition ${
                        isSelected
                          ? "border-indigo-500 ring-2 ring-indigo-500/40 scale-105"
                          : "border-white/10 hover:border-white/30 opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                      {isSelected && (
                        <div className="absolute inset-0 bg-indigo-600/30 flex items-center justify-center">
                          <div className="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center shadow">
                            <Check className="w-3.5 h-3.5 text-white" />
                          </div>
                        </div>
                      )}
                      {isSelected && (
                        <span className="absolute bottom-0 inset-x-0 bg-indigo-600/90 text-[9px] font-semibold text-white text-center py-0.5">
                          Cover
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-zinc-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition flex items-center gap-2 shadow-lg shadow-indigo-600/25 disabled:opacity-50"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {saving ? "Syncing to Cloud..." : "Save Achievement"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
