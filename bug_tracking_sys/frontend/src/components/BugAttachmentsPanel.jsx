import { useEffect, useRef, useState } from "react";

import { downloadBugAttachment, uploadBugAttachments } from "../api/bugs.js";
import { extractFieldErrors, getErrorMessage } from "../api/errors.js";
import { formatDateTime, formatFileSize } from "../utils/format.js";

const DEFAULT_LIMITS = {
  allowedExtensions: ["png", "jpg", "jpeg", "pdf", "txt"],
  maxSizeBytes: 5 * 1024 * 1024,
  maxFilesPerBug: 10,
};

function saveBlobToDisk(blob, filename) {
  if (
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function" ||
    typeof document === "undefined"
  ) {
    return;
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename || "download";
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => {
      if (typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(objectUrl);
      }
    }, 0);
  }
}

export default function BugAttachmentsPanel({
  bugId,
  attachments,
  onAttachmentsChange,
  canUpload = false,
  limits = DEFAULT_LIMITS,
}) {
  const effectiveLimits = { ...DEFAULT_LIMITS, ...(limits || {}) };
  const allowedExtensions = effectiveLimits.allowedExtensions || [];
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [previews, setPreviews] = useState({});
  const fileInputRef = useRef(null);
  const previewsRef = useRef(previews);
  previewsRef.current = previews;

  useEffect(
    () => () => {
      if (typeof URL === "undefined" || typeof URL.revokeObjectURL !== "function") {
        return;
      }
      for (const preview of Object.values(previewsRef.current)) {
        if (preview?.url) {
          URL.revokeObjectURL(preview.url);
        }
      }
    },
    [],
  );

  function validateFiles(files) {
    const errors = [];
    const allowedLabel = allowedExtensions.map((ext) => `.${ext}`).join(", ");
    if (!files || files.length === 0) {
      return ["Select at least one file to upload."];
    }
    const remaining = Math.max(
      0,
      effectiveLimits.maxFilesPerBug - attachments.length,
    );
    if (files.length > remaining) {
      errors.push(
        `A bug can have at most ${effectiveLimits.maxFilesPerBug} attachments (${remaining} remaining).`,
      );
    }
    for (const file of files) {
      const name = file?.name || "file";
      const dotIndex = name.lastIndexOf(".");
      const extension =
        dotIndex > 0 ? name.slice(dotIndex + 1).toLowerCase() : "";
      if (!extension || !allowedExtensions.includes(extension)) {
        errors.push(
          `${name}: Unsupported file type. Allowed types: ${allowedLabel || "none"}.`,
        );
        continue;
      }
      if (file.size === 0) {
        errors.push(`${name}: File is empty.`);
        continue;
      }
      if (file.size > effectiveLimits.maxSizeBytes) {
        errors.push(
          `${name}: File exceeds the maximum allowed size of ${formatFileSize(effectiveLimits.maxSizeBytes)}.`,
        );
      }
    }
    return errors;
  }

  function handleFileSelection(event) {
    setSelectedFiles(Array.from(event.target.files || []));
    setActionError("");
    setSuccessMessage("");
  }

  async function handleUpload(event) {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");
    const errors = validateFiles(selectedFiles);
    if (errors.length > 0) {
      setActionError(errors.join(" "));
      return;
    }

    setUploading(true);
    try {
      const created = await uploadBugAttachments(bugId, selectedFiles);
      onAttachmentsChange([...attachments, ...created]);
      const count = created.length;
      setSuccessMessage(
        `${count} attachment${count === 1 ? "" : "s"} uploaded.`,
      );
      setSelectedFiles([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      const fields = extractFieldErrors(error);
      setActionError(
        fields.files ||
          fields.detail ||
          fields.non_field_errors ||
          getErrorMessage(error, "Unable to upload attachments."),
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(attachment) {
    setActionError("");
    setSuccessMessage("");
    setDownloadingId(attachment.id);
    try {
      const { blob, filename } = await downloadBugAttachment(
        bugId,
        attachment.id,
        attachment.original_filename,
      );
      const finalName = filename || attachment.original_filename;
      saveBlobToDisk(blob, finalName);
      setSuccessMessage(`Downloaded ${finalName}.`);
    } catch (error) {
      setActionError(getErrorMessage(error, "Unable to download attachment."));
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleTogglePreview(attachment) {
    const existing = previews[attachment.id];
    if (existing?.url) {
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(existing.url);
      }
      setPreviews((previous) => {
        const next = { ...previous };
        delete next[attachment.id];
        return next;
      });
      return;
    }

    setPreviews((previous) => ({
      ...previous,
      [attachment.id]: { url: "", loading: true, error: "" },
    }));
    try {
      const { blob } = await downloadBugAttachment(
        bugId,
        attachment.id,
        attachment.original_filename,
      );
      let url = "";
      if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        url = URL.createObjectURL(blob);
      }
      setPreviews((previous) => ({
        ...previous,
        [attachment.id]: { url, loading: false, error: "" },
      }));
    } catch (error) {
      setPreviews((previous) => ({
        ...previous,
        [attachment.id]: {
          url: "",
          loading: false,
          error: getErrorMessage(error, "Unable to load preview."),
        },
      }));
    }
  }

  return (
    <section className="panel" aria-labelledby="bug-attachments-heading">
      <div className="panel-header">
        <h2 id="bug-attachments-heading">Attachments</h2>
        <span className="panel-count">
          {attachments.length} total
        </span>
      </div>

      {successMessage && (
        <div className="alert alert-success" role="status">
          {successMessage}
        </div>
      )}
      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      {canUpload && (
        <form
          className="attachment-upload-form"
          onSubmit={handleUpload}
          noValidate
          aria-label="Upload attachments"
        >
          <div className="form-field">
            <label htmlFor="attachment-files">Attach files</label>
            <input
              id="attachment-files"
              ref={fileInputRef}
              name="files"
              type="file"
              multiple
              accept={allowedExtensions.map((ext) => `.${ext}`).join(",")}
              onChange={handleFileSelection}
              disabled={uploading}
              aria-describedby="attachment-files-hint"
            />
            <p id="attachment-files-hint" className="field-hint">
              Allowed types:{" "}
              {allowedExtensions.map((ext) => `.${ext.toUpperCase()}`).join(", ")}.
              Max {formatFileSize(effectiveLimits.maxSizeBytes)} per file, up to{" "}
              {effectiveLimits.maxFilesPerBug} files per bug. Files are scanned
              and stored securely by the backend; never upload executables.
            </p>
            {selectedFiles.length > 0 && (
              <ul className="selected-file-list" aria-label="Selected files">
                {selectedFiles.map((file) => (
                  <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                    {file.name} ({formatFileSize(file.size)})
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="form-actions">
            <button
              type="submit"
              className="button button-primary button-small"
              disabled={uploading}
            >
              {uploading ? "Uploading\u2026" : "Upload attachments"}
            </button>
          </div>
        </form>
      )}

      {attachments.length === 0 ? (
        <p className="empty-state">No attachments have been added to this bug yet.</p>
      ) : (
        <ul className="attachment-list">
          {attachments.map((attachment) => {
            const isImage = String(attachment.content_type || "").startsWith(
              "image/",
            );
            const preview = previews[attachment.id];
            return (
              <li key={attachment.id} className="attachment-item">
                <div className="attachment-summary">
                  <div>
                    <span className="attachment-name">
                      {attachment.original_filename}
                    </span>
                    <span className="cell-subtext">
                      {attachment.content_type} &middot;{" "}
                      {formatFileSize(attachment.file_size)} &middot; Uploaded by{" "}
                      {attachment.uploaded_by_username || "Unknown"} on{" "}
                      {formatDateTime(attachment.created_at)}
                    </span>
                  </div>
                  <div className="table-actions">
                    <button
                      type="button"
                      className="button button-secondary button-small"
                      onClick={() => handleDownload(attachment)}
                      disabled={downloadingId === attachment.id}
                      aria-label={`Download ${attachment.original_filename}`}
                    >
                      {downloadingId === attachment.id
                        ? "Downloading\u2026"
                        : "Download"}
                    </button>
                    {isImage && (
                      <button
                        type="button"
                        className="button button-secondary button-small"
                        onClick={() => handleTogglePreview(attachment)}
                        aria-label={
                          preview?.url
                            ? `Hide preview ${attachment.original_filename}`
                            : `Preview ${attachment.original_filename}`
                        }
                      >
                        {preview?.url ? "Hide preview" : "Preview"}
                      </button>
                    )}
                  </div>
                </div>
                {preview?.loading && (
                  <p className="loading-message" role="status">
                    Loading preview&hellip;
                  </p>
                )}
                {preview?.error && (
                  <p className="field-error">{preview.error}</p>
                )}
                {preview?.url && (
                  <img
                    className="attachment-preview-image"
                    src={preview.url}
                    alt={`Preview of ${attachment.original_filename}`}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
