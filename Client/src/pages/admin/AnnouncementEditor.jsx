import { useEffect, useRef, useState } from "react";
import { ExternalLink, Megaphone, X } from "lucide-react";
import { announcementUrl } from "../../../../Shared/announcement-url.js";
import api from "../../utils/axios";
import { POST_IMAGE_ACCEPT, validatePostImage } from "../../utils/feedImages";

const field = "announcement-field";
const audiences = {
  all: "Everyone in the portal",
  alumni: "Alumni",
  students: "Students",
};

export default function AnnouncementEditor({
  form,
  setForm,
  editing,
  saving,
  onSave,
  onClose,
}) {
  const dialog = useRef(null);
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState("");
  const [uploading, setUploading] = useState(false);
  const busy = saving || uploading;

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  const previewUrl = image?.previewUrl;
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const update = (name, value) =>
    setForm((current) => ({ ...current, [name]: value }));
  const cover = previewUrl || announcementUrl(form.coverUrl);
  const link = announcementUrl(form.linkUrl);

  function validateUrl(event, name) {
    const { value } = event.target;
    event.target.setCustomValidity(
      value && !announcementUrl(value) ? "Enter a valid HTTPS URL." : "",
    );
    update(name, value);
  }

  function selectImage(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      validatePostImage(file);
      setImage({ file, previewUrl: URL.createObjectURL(file) });
      setImageError("");
    } catch (error) {
      setImageError(error.message);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    if (!image) {
      await onSave(form);
      return;
    }
    setUploading(true);
    setImageError("");
    try {
      const payload = new FormData();
      payload.append("image", image.file);
      const { data } = await api.post("/upload/announcement-image", payload, {
        timeout: 90000,
      });
      const coverUrl = announcementUrl(data.url);
      if (!data.success || !coverUrl)
        throw new Error("The upload did not return an image URL.");
      update("coverUrl", coverUrl);
      setImage(null);
      await onSave({ ...form, coverUrl });
    } catch (error) {
      setImageError(
        error.response?.data?.message ||
          error.message ||
          "Could not upload the cover image.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="announcement-editor"
      aria-labelledby="announcement-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form onSubmit={save}>
        <header className="announcement-editor-header">
          <h2 id="announcement-editor-title">
            {editing ? "Edit announcement" : "New announcement"}
          </h2>
          <button
            type="button"
            className="announcement-button"
            aria-label="Close editor"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <fieldset disabled={busy} className="announcement-editor-grid">
          <section
            className="announcement-editor-content"
            aria-labelledby="announcement-content-title"
          >
            <h3 id="announcement-content-title">Content</h3>
            <label>
              Title{" "}
              <input
                className={field}
                value={form.title}
                required
                onChange={(e) => update("title", e.target.value)}
                placeholder="e.g. Grand Alumni Homecoming 2026"
              />
            </label>
            <label>
              <span>
                Courtesy{" "}
                <small className="announcement-field-optional">
                  (optional)
                </small>
              </span>
              <input
                className={field}
                value={form.courtesy}
                maxLength={160}
                onChange={(e) => update("courtesy", e.target.value)}
                placeholder="e.g. StratCom | SCO"
              />
            </label>
            <label>
              Announcement{" "}
              <textarea
                className={field}
                value={form.body}
                rows={7}
                onChange={(e) => update("body", e.target.value)}
                placeholder="Write the full announcement here…"
              />
            </label>
            <div className="announcement-editor-links">
              <div>
                <label>
                  Upload cover image{" "}
                  <input
                    className={field}
                    type="file"
                    accept={POST_IMAGE_ACCEPT}
                    onChange={selectImage}
                    aria-describedby="announcement-image-help"
                  />
                </label>
                <p
                  id="announcement-image-help"
                  className="announcement-image-help"
                >
                  JPG, PNG, GIF or WebP up to 10 MB.
                </p>
                {image && (
                  <p className="announcement-image-help">{image.file.name}</p>
                )}
                {cover && (
                  <button
                    type="button"
                    className="announcement-button"
                    onClick={() => {
                      setImage(null);
                      setImageError("");
                      update("coverUrl", "");
                    }}
                  >
                    Remove cover
                  </button>
                )}
                {imageError && (
                  <p className="announcement-image-error" role="alert">
                    {imageError}
                  </p>
                )}
              </div>
              <label>
                Related link{" "}
                <input
                  className={field}
                  type="url"
                  value={form.linkUrl}
                  onChange={(e) => validateUrl(e, "linkUrl")}
                  placeholder="https://…"
                />
              </label>
            </div>
          </section>
          <aside className="announcement-editor-sidebar">
            <section
              className="announcement-settings"
              aria-labelledby="announcement-settings-title"
            >
              <h3 id="announcement-settings-title">Publishing</h3>
              <label>
                Portal audience
                <select
                  className={field}
                  value={form.audience}
                  onChange={(e) => update("audience", e.target.value)}
                >
                  {Object.entries(audiences).map(([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="announcement-toggle">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => update("isActive", e.target.checked)}
                />
                Published
              </label>
              <label className="announcement-toggle">
                <input
                  type="checkbox"
                  checked={form.showOnHomepage}
                  onChange={(e) => update("showOnHomepage", e.target.checked)}
                  aria-describedby="announcement-homepage-help"
                />
                Show on public homepage
              </label>
              <p id="announcement-homepage-help">
                Once published, anyone can read this in Alumni news &amp;
                stories.
              </p>
            </section>
            <section
              className="announcement-preview"
              aria-labelledby="announcement-preview-title"
            >
              <h3 id="announcement-preview-title">Live preview</h3>
              <div className="announcement-preview-card">
                {cover ? (
                  <img
                    key={cover}
                    src={cover}
                    alt=""
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Megaphone size={20} />
                )}
                <strong>{form.title.trim() || "Announcement title"}</strong>
                {form.courtesy.trim() && (
                  <span className="announcement-preview-courtesy">
                    {form.courtesy.trim()}
                  </span>
                )}
                <p>{form.body || "Your announcement will appear here."}</p>
                {link && (
                  <a href={link} target="_blank" rel="noreferrer">
                    Related link <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </section>
          </aside>
        </fieldset>
        <footer className="announcement-editor-footer">
          <button
            type="button"
            className="announcement-button"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="announcement-button announcement-button-primary"
            disabled={busy}
          >
            {uploading
              ? "Uploading cover…"
              : saving
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : form.isActive
                    ? "Publish announcement"
                    : "Save draft"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
