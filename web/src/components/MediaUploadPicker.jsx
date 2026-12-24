import React, { useRef, useState } from "react";
import { UploadCloud, Film, Image as ImageIcon, FileText, Link2, CheckCircle2 } from "lucide-react";
import { resolveMediaUrl, uploadMediaFile } from "../api";

export default function MediaUploadPicker({
  accept = "video/*,image/*,.pdf",
  label = "Upload Video or Media from Your Device",
  valueUrl = "",
  mediaType = "VIDEO",
  onUploaded,
  onUrlChange,
  notify
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileInfo, setFileInfo] = useState(null);
  const [localPreview, setLocalPreview] = useState(null);

  const handleFile = async (file) => {
    if (!file) return;
    const previewObjUrl = file.type.startsWith("video/") || file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : null;
    setLocalPreview({ url: previewObjUrl, mime: file.type, name: file.name });
    setUploading(true);
    setProgress(0);
    try {
      const res = await uploadMediaFile(file, (pct) => setProgress(pct));
      setFileInfo({
        name: file.name,
        sizeMb: (file.size / (1024 * 1024)).toFixed(2),
        media_type: res.media_type
      });
      if (typeof onUploaded === "function") {
        onUploaded({
          file_url: res.file_url,
          media_type: res.media_type,
          file_size_bytes: res.file_size_bytes,
          titleSuggestion: file.name.replace(/\.[^.]+$/, "")
        });
      }
      if (notify) notify(`Uploaded "${file.name}"!`);
    } catch (err) {
      if (notify) notify(err.message);
    } finally {
      setUploading(false);
    }
  };

  const effectiveUrl = localPreview?.url || resolveMediaUrl(valueUrl);
  const isVideo = (localPreview?.mime || "").startsWith("video/") ||
    mediaType === "VIDEO" ||
    /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(effectiveUrl);
  const isImage = (localPreview?.mime || "").startsWith("image/") ||
    (mediaType === "IMAGE" && effectiveUrl && !isVideo);

  return (
    <div>
      <div
        className={`upload-dropzone ${dragging ? "dragging" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          style={{ display: "none" }}
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <UploadCloud size={26} color="var(--gold)" />
        <div style={{ fontWeight: 700, marginTop: "0.35rem", fontSize: "0.9rem" }}>{label}</div>
        <div style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "0.18rem" }}>
          Drag & drop or click to choose `.mp4`, `.webm`, `.mov`, images, or `.pdf` (up to 100 MB)
        </div>
      </div>

      {uploading && (
        <div style={{ marginTop: "0.55rem" }}>
          <div style={{ fontSize: "0.78rem", color: "var(--gold)", marginBottom: "0.25rem" }}>
            Uploading to Cosmic Storage… {progress}%
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {fileInfo && !uploading && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginTop: "0.5rem", fontSize: "0.8rem", color: "var(--emerald)" }}>
          <CheckCircle2 size={15} /> Ready: <strong>{fileInfo.name}</strong> ({fileInfo.sizeMb} MB • {fileInfo.media_type})
        </div>
      )}

      {effectiveUrl && (isVideo || isImage) && (
        <div style={{ marginTop: "0.6rem" }}>
          {isVideo ? (
            <video
              controls
              muted
              playsInline
              src={effectiveUrl}
              style={{ width: "100%", maxHeight: 220, borderRadius: 12, background: "#000", border: "1px solid var(--border-subtle)" }}
            />
          ) : (
            <img
              src={effectiveUrl}
              alt="Upload preview"
              style={{ width: "100%", maxHeight: 240, objectFit: "contain", background: "#000", borderRadius: 12, border: "1px solid var(--border-subtle)" }}
            />
          )}
        </div>
      )}

      {typeof onUrlChange === "function" && (
        <div style={{ marginTop: "0.55rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.76rem", color: "var(--text-muted)" }}>
            <Link2 size={13} /> Or paste a video / YouTube / image URL
          </div>
          <input
            className="input"
            placeholder="https://... or /api/uploads/..."
            value={valueUrl}
            onChange={(e) => onUrlChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
