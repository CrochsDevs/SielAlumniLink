import { ADMIN_ROWS_PER_PAGE } from "../../utils/admin-pagination";
import TracerStudyCard from "./TracerStudyCard";
import SurveyDraftDialog from "./SurveyDraftDialog";
import { latestSurveyDraft, removeSurveyDraft } from "../../utils/survey-drafts";
import ContentSkeleton from "../../components/ui/Skeleton";
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import AdminStatCard from "../../components/admin/AdminStatCard";
import {
  AdminStatGrid,
  AdminTabs,
  AdminButton,
} from "../../components/admin/AdminUI";
import PageHeader from "../../components/ui/PageHeader";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import { gooeyToast as toast } from "goey-toast";
import {
  Search,
  Plus,
  FileText,
  ListChecks,
  Power,
  BarChart3,
  ClipboardList,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import AdminSidebar from "../../layout/sidebar/admin/adminSidebar";
import AdminTopbar from "../../layout/topbar/alumni/adminTopbar";
import DataPagination from "../../components/ui/data-pagination";
import api from "../../utils/axios";

const SURVEY_COLUMNS = [
  {
    accessorKey: "title",
    header: "Tracer Study",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "questions",
    header: "Questions",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "isActive",
    header: "Status",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "createdAt",
    header: "Created",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "actions",
    header: "Actions",
    meta: { headerClassName: "px-5 py-3 font-semibold text-right" },
  },
];

export default function AdminSurveys() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const owner = user?.authId || user?._id;
  const [recoverableDraft, setRecoverableDraft] = useState(null);
  useEffect(() => { setRecoverableDraft(latestSurveyDraft(owner)); }, [owner]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  const [activeTab, setActiveTab] = useState("questions");

  const fetchSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/surveys", { params: { all: "true" } });
      setSurveys(res.data.data || []);
    } catch (err) {
      toast.error("Error", {
        description: err.response?.data?.message || "Failed to load tracer studies",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSurveys();
  }, [fetchSurveys]);

  const counts = useMemo(
    () => ({
      total: surveys.length,
      active: surveys.filter((s) => s.isActive).length,
      questions: surveys.reduce(
        (sum, s) => sum + (s.questions?.length || 0),
        0,
      ),
    }),
    [surveys],
  );

  const filtered = surveys.filter((s) =>
    `${s.title} ${s.description || ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  const surveysTable = useReactTable({
    data: filtered,
    columns: SURVEY_COLUMNS,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => String(row._id ?? row.authId ?? row.email),
    autoResetPageIndex: false,
    state: {
      pagination: {
        pageIndex: Math.min(
          page - 1,
          Math.max(0, Math.ceil(filtered.length / perPage) - 1),
        ),
        pageSize: perPage,
      },
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function"
          ? updater(surveysTable.getState().pagination)
          : updater;
      setPage(next.pageIndex + 1);
      setPerPage(next.pageSize);
    },
  });
  const totalPages = Math.max(1, surveysTable.getPageCount());
  const paged = surveysTable.getRowModel().rows.map((row) => row.original);

  const openAdd = () => navigate('/admin/surveys/new');
  const openEdit = survey => navigate(`/admin/surveys/${survey._id}/edit`);
  const openResults = survey => navigate(`/admin/surveys/${survey._id}/responses`);

  const handleDelete = async (survey) => {
    const result = await Swal.fire({
      title: "Delete tracer study?",
      text: `${survey.title} will be removed.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, delete",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;
    try {
      await api.delete(`/surveys/${survey._id}`);
      fetchSurveys();
      toast.success("Deleted");
    } catch (err) {
      toast.error("Error", {
        description: err.response?.data?.message || "Failed to delete tracer study",
      });
    }
  };

  const toggleActive = async (survey) => {
    try {
      await api.put(`/surveys/${survey._id}`, { isActive: !survey.isActive });
      fetchSurveys();
    } catch (err) {
      toast.error("Error", {
        description: err.response?.data?.message || "Failed to update tracer study",
      });
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      {recoverableDraft && <SurveyDraftDialog draft={recoverableDraft}
        onContinue={() => navigate(recoverableDraft.surveyId ? `/admin/surveys/${recoverableDraft.surveyId}/edit` : '/admin/surveys/new', { state: { resumeDraftToken: `${Date.now()}-${Math.random()}` } })}
        onDiscard={() => {
          removeSurveyDraft(owner, recoverableDraft.surveyId);
          setRecoverableDraft(null);
          if (!recoverableDraft.surveyId) navigate('/admin/surveys/new');
        }}
        onNew={() => { setRecoverableDraft(null); navigate('/admin/surveys/new'); }} />}
      <AdminSidebar
        user={user}
        mobileOpen={sidebarOpen}
        setMobileOpen={setSidebarOpen}
      />

      <div className="lg:pl-64">
        <AdminTopbar
          user={user}
          title="Tracer Study"
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="workspace-page mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          <PageHeader
            title="Tracer Study"
            description="Create tracer studies and review responses from your community."
          />
          <AdminStatGrid columns={3}>
            {[
              {
                label: "Total Tracer Studies",
                value: counts.total,
                icon: FileText,
                caption: "community tracer studies",
                detail: "Active and inactive tracer studies",
              },
              {
                label: "Active",
                value: counts.active,
                icon: Power,
                caption: "accepting responses",
                detail: "Available to community members",
              },
              {
                label: "Questions",
                value: counts.questions,
                icon: ListChecks,
                caption: "tracer study questions",
                detail: "Across all tracer studies",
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

          <AdminTabs
            label="Tracer Study views"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: "questions", label: "Questions", icon: FileText },
              {
                id: "responses",
                label: "Responses",
                icon: BarChart3,
              },
            ]}
          />

          {/* Questions tab */}
          {activeTab === "questions" && (
            <div className="admin-panel">
              <div className="admin-toolbar">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                  <input
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search tracer studies..."
                    className="h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-9 pr-3 text-[12.5px] outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
                  />
                </div>

                <AdminButton onClick={openAdd}>
                  <Plus size={15} />
                  New Tracer Study
                </AdminButton>
              </div>

              <div className="px-4 pb-5 sm:px-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Recent forms</h2>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">{filtered.length} tracer studies</span>
                </div>
                {loading ? (
                  <ContentSkeleton variant="cards" count={3} label="Loading tracer studies..." />
                ) : paged.length > 0 ? (
                  <div aria-label="Tracer study forms" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {paged.map((survey) => <TracerStudyCard key={survey._id} study={survey}
                      onEdit={openEdit} onResults={openResults} onToggle={toggleActive} onDelete={handleDelete} onSend={survey => navigate(`/admin/surveys/send?surveyId=${encodeURIComponent(survey._id)}`)} />)}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-zinc-200 px-5 py-12 text-center dark:border-zinc-700">
                    <ClipboardList className="mx-auto mb-3 h-8 w-8 text-brand" />
                    <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">{surveys.length === 0 ? "No tracer studies yet" : "No tracer studies found"}</p>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{surveys.length === 0 ? "Click New Tracer Study to create one." : "Try a different keyword."}</p>
                  </div>
                )}
              </div>
              <DataPagination
                page={Math.min(page, totalPages)}
                totalPages={totalPages}
                onPageChange={(value) => surveysTable.setPageIndex(value - 1)}
                perPage={perPage}
                onPerPageChange={(pageSize) =>
                  surveysTable.setPagination({ pageIndex: 0, pageSize })
                }
                totalItems={filtered.length}
                itemLabel="tracer studies"
              />
            </div>
          )}

          {/* Responses tab */}
          {activeTab === "responses" && (
            <div className="admin-panel admin-data-table overflow-hidden">
              <div className="border-b border-zinc-100 dark:border-zinc-800 p-4">
                <h2 className="admin-section-title flex items-center gap-2 text-[14px] font-extrabold text-zinc-900 dark:text-zinc-100">
                  <BarChart3 className="h-4 w-4 text-brand dark:text-brand" />
                  Tracer Study Responses
                </h2>
                <p className="mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                  View all respondent answers per tracer study.
                </p>
              </div>
              {loading ? (
                <ContentSkeleton variant="table" count={5} label="Loading responses..." />
              ) : surveys.length === 0 ? (
                <div className="p-10 text-center">
                  <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-brand dark:text-brand">
                    <ClipboardList className="h-6 w-6" />
                  </span>
                  <p className="text-[13px] font-bold text-zinc-700 dark:text-zinc-200">
                    No tracer studies yet
                  </p>
                  <p className="mt-0.5 text-[12px] text-zinc-400 dark:text-zinc-500">
                    Create a tracer study to see responses.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {surveys.map((survey) => (
                    <div key={survey._id} className="p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[13.5px] font-bold text-zinc-900 dark:text-zinc-100">
                            {survey.title}
                          </p>
                          <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                            {survey.questions?.length || 0} questions
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openResults(survey)}
                          className="flex items-center gap-1.5 rounded-lg bg-brand/10 px-3 py-1.5 text-[11.5px] font-bold text-brand transition hover:bg-brand hover:text-white"
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          View
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

    </div>
  );
}
