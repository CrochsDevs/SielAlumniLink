import { ADMIN_ROWS_PER_PAGE } from "../../utils/admin-pagination";
import ContentSkeleton from "../../components/ui/Skeleton";
import AdminStatCard from "../../components/admin/AdminStatCard";
import { AdminStatGrid, AdminButton } from "../../components/admin/AdminUI";
import PageHeader from "../../components/ui/PageHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { gooeyToast as toast } from "goey-toast";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Megaphone,
  Eye,
  EyeOff,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import AdminSidebar from "../../layout/sidebar/admin/adminSidebar";
import AdminTopbar from "../../layout/topbar/alumni/adminTopbar";
import DataPagination from "../../components/ui/data-pagination";
import api from "../../utils/axios";

import AnnouncementEditor from "./AnnouncementEditor";
import "./adminAnnouncements.css";

const EMPTY_FORM = { title: "", courtesy: "", body: "", coverUrl: "", linkUrl: "", audience: "all", isActive: true, showOnHomepage: false };

export default function AdminAnnouncements() {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchItems = useCallback((signal) => {
    return api.get("/announcements", { params: { all: "true" }, signal })
      .then(({ data }) => {
        if (!signal?.aborted) setItems(data.data || []);
      })
      .catch((err) => {
        if (signal?.aborted) return;
        toast.error("Error", {
          description: err.response?.data?.message || "Failed to load announcements",
        });
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchItems(controller.signal);
    return () => controller.abort();
  }, [fetchItems]);

  const counts = useMemo(
    () => ({
      total: items.length,
      active: items.filter((a) => a.isActive).length,
    }),
    [items],
  );

  const filtered = items.filter((a) =>
    `${a.title} ${a.body || ""}`.toLowerCase().includes(query.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      title: item.title || "",
      courtesy: item.courtesy || "",
      body: item.body || "",
      coverUrl: item.coverUrl || "",
      linkUrl: item.linkUrl || "",
      audience: item.audience || "all",
      isActive: item.isActive !== false,
      showOnHomepage: item.showOnHomepage === true,
    });
    setModalOpen(true);
  };

  const handleSave = async (announcement) => {
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/announcements/${editing._id}`, announcement);
      } else {
        await api.post("/announcements", announcement);
      }
      setModalOpen(false);
      fetchItems();
      toast.success("Saved");
    } catch (err) {
      toast.error("Error", {
        description:
          err.response?.data?.message || "Failed to save announcement",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    const result = await Swal.fire({
      title: "Delete announcement?",
      text: `${item.title} will be removed.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, delete",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;
    try {
      await api.delete(`/announcements/${item._id}`);
      fetchItems();
      toast.success("Deleted");
    } catch (err) {
      toast.error("Error", {
        description:
          err.response?.data?.message || "Failed to delete announcement",
      });
    }
  };

  const toggleActive = async (item) => {
    try {
      await api.put(`/announcements/${item._id}`, { isActive: !item.isActive });
      fetchItems();
    } catch (err) {
      toast.error("Error", {
        description:
          err.response?.data?.message || "Failed to update announcement",
      });
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <AdminSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />

      <div className="lg:pl-64">
        <AdminTopbar
          user={user}
          title="Announcements"
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="workspace-page mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          <PageHeader
            title="Announcements"
            description="Share updates and manage announcements for your community."
          />
          <AdminStatGrid columns={2}>
            {[
              {
                label: "Total announcements",
                value: counts.total,
                icon: Megaphone,
                caption: "community updates",
                detail: "Published and draft announcements",
              },
              {
                label: "Published",
                value: counts.active,
                icon: Eye,
                caption: "active announcements",
                detail: "Visible to the selected audience",
              },
            ].map((item, index) => (
              <AdminStatCard
                key={item.label}
                {...item}
                featured={index === 0}
                loading={loading}
              />
            ))}
          </AdminStatGrid>

          <div className="admin-panel overflow-hidden">
            <div className="admin-toolbar">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search announcements"
                  placeholder="Search announcements..."
                  className="h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-9 pr-3 text-[12.5px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15"
                />
              </div>
              <AdminButton onClick={openAdd}>
                <Plus size={15} />
                New Announcement
              </AdminButton>
            </div>

            {loading ? (
              <ContentSkeleton variant="list" count={3} label="Loading announcements..." />
            ) : (
              paged.length ? (
                <div className="announcement-admin-grid">
                  {paged.map((item) => (
                    <article key={item._id} className="announcement-admin-card">
                      {item.coverUrl && <img src={item.coverUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                      <div className="announcement-admin-card-content">
                        <div className="announcement-card-meta">
                          <span>{item.isActive ? "Published" : "Draft"}</span>
                          <span>{item.audience === "alumni" ? "Alumni" : item.audience === "students" ? "Students" : "Everyone"}</span>
                          {item.showOnHomepage && <span>{item.isActive ? "On public homepage" : "Homepage when published"}</span>}
                        </div>
                        <h2>{item.title}</h2>
                        {item.body && <p>{item.body}</p>}
                        {item.createdAt && <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" })}</time>}
                      </div>
                      <footer>
                        <button type="button" className="announcement-button" onClick={() => openEdit(item)}><Pencil size={14} /> Edit</button>
                        <button type="button" className="announcement-button" onClick={() => toggleActive(item)}>
                          {item.isActive ? <EyeOff size={14} /> : <Eye size={14} />}
                          {item.isActive ? "Unpublish" : "Publish"}
                        </button>
                        <button type="button" className="announcement-button announcement-delete" onClick={() => handleDelete(item)} aria-label={`Delete ${item.title}`}><Trash2 size={15} /></button>
                      </footer>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="p-10 text-center">
                  <Megaphone className="mx-auto mb-3 text-brand" size={25} />
                  <p className="font-semibold">{items.length ? "No announcements found" : "No announcements yet"}</p>
                </div>
              )
            )}

            <DataPagination
              page={currentPage}
              totalPages={totalPages}
              onPageChange={setPage}
              perPage={perPage}
              onPerPageChange={(pageSize) => { setPerPage(pageSize); setPage(1); }}
              totalItems={filtered.length}
              itemLabel="announcements"
            />
          </div>
        </main>
      </div>

      {modalOpen && (
        <AnnouncementEditor
          form={form}
          setForm={setForm}
          editing={editing}
          saving={saving}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
