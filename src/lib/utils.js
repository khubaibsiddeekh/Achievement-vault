export const CATEGORIES = [
  "All",
  "Hackathons",
  "Academic",
  "Career",
  "Personal",
];

export function getFileCategory(mimeType = "", fileName = "") {
  const type = mimeType.toLowerCase();
  const ext = fileName.split(".").pop()?.toLowerCase() || "";

  if (
    type.startsWith("image/") ||
    [
      "jpg",
      "jpeg",
      "png",
      "gif",
      "webp",
      "bmp",
      "svg",
      "heic",
      "heif",
    ].includes(ext)
  ) {
    return "photo";
  }

  if (
    type.startsWith("video/") ||
    ["mp4", "mov", "avi", "mkv", "webm", "m4v", "3gp"].includes(ext)
  ) {
    return "video";
  }

  if (type === "application/pdf" || ext === "pdf") {
    return "pdf";
  }

  return "other";
}

export function formatFileSize(bytes = 0) {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}
export const formatBytes = formatFileSize;
