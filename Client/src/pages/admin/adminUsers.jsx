import { ADMIN_ROWS_PER_PAGE } from "../../utils/admin-pagination";
import GraduationCapLoader from "../../components/ui/GraduationCapLoader";
import RegisterUserDialog from "./RegisterUserDialog";
import ImportUsersDialog from "./ImportUsersDialog";
import EditUserDialog from "./EditUserDialog";
import { useNavigate } from "react-router-dom";
import ContentSkeleton from "../../components/ui/Skeleton";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  AdminStatGrid,
  AdminTabs,
  AdminButton,
} from "../../components/admin/AdminUI";
import AdminStatCard from "../../components/admin/AdminStatCard";
import PageHeader from "../../components/ui/PageHeader";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { gooeyToast as toast } from "goey-toast";
import {
  Search,
  ChevronDown,
  Users as UsersIcon,
  GraduationCap,
  BookOpen,
  RefreshCw,
  DatabaseZap,
  Circle,
  UserPlus,
  Mail,
  Pencil,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { usePresence } from "../../realtime/usePresence";
import AdminSidebar from "../../layout/sidebar/admin/adminSidebar";
import AdminTopbar from "../../layout/topbar/alumni/adminTopbar";
import api from "../../utils/axios";
import { Roles } from "../../utils/roles";
import DataPagination from "../../components/ui/data-pagination";
import { canInvite, invitationState, sendInvitationQueue } from "../../utils/user-invitations";
import { newestUsersFirst } from "../../utils/user-directory-order";
import { userSource } from "../../utils/user-source";
import "./adminUsers.css";

const USER_COLUMNS = [
  {
    accessorKey: "studentId",
    header: "Student ID",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "name",
    header: "Full Name",
    meta: { headerClassName: "px-5 py-3 font-semibold min-w-[200px]" },
  },
  {
    accessorKey: "program",
    header: "Program/Course",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "yearLevel",
    header: "Year Level",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "section",
    header: "Section",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "academicStatus",
    header: "Academic Status",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "email",
    header: "Email",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "contactNumber",
    header: "Contact Number",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "address",
    header: "Address",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "birthday",
    header: "Birthday",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "role",
    header: "Role",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  {
    accessorKey: "presence",
    header: "Status",
    meta: { headerClassName: "px-5 py-3 font-semibold" },
  },
  { id: "invitation", header: "Invitation", meta: { headerClassName: "px-5 py-3 font-semibold" } },
  { id: "actions", header: "Actions", meta: { headerClassName: "px-5 py-3 font-semibold" } },
];

const ALUMNI_COLUMNS = [
  {
    id: "alumniId",
    accessorFn: (member) => member.alumniId || member.studentId,
    header: "ID number",
  },
  { accessorKey: "lastName", header: "Last Name" },
  { accessorKey: "firstName", header: "First Name" },
  { accessorKey: "middleName", header: "Middle Name" },
  { accessorKey: "sex", header: "Sex" },
  { accessorKey: "graduationAcademicYear", header: "Graduation academic year" },
  ...USER_COLUMNS.filter((column) =>
    [
      "program",
      "email",
      "contactNumber",
      "address",
      "birthday",
      "role",
      "presence",
    ].includes(column.accessorKey) || ["invitation", "actions"].includes(column.id),
  ),
].map((column) => ({
  ...column,
  meta: column.meta || { headerClassName: "px-5 py-3 font-semibold" },
}));

const ROLE_META = {
  [Roles.ALUMNI]: {
    icon: GraduationCap,
    style: "bg-brand/10 text-brand ring-emerald-200/60",
  },
  [Roles.STUDENT]: {
    icon: BookOpen,
    style: "bg-blue-50 text-blue-600 ring-blue-200/60",
  },
};

const USER_COLUMN_WIDTHS = {
  selection: 52,
  alumniId: 160, studentId: 160, name: 250, lastName: 180,
  firstName: 200, middleName: 180, sex: 90, program: 260,
  graduationAcademicYear: 230,
  yearLevel: 130, section: 130, academicStatus: 180, email: 280,
  contactNumber: 170, address: 300, birthday: 160, role: 130,
  presence: 180, invitation: 220, actions: 420,
};

const formatBirthday = (value) => {
  if (!value || typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return "\u2014";
  const date = new Date(`${value}T00:00:00Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  )
    return "\u2014";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatRelative = (iso) => {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};

export default function AdminUsers() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { onlineIds, lastSeen } = usePresence();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState(Roles.ALUMNI);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [audit, setAudit] = useState([]);
  const [userPage, setUserPage] = useState(1);
  const [userPerPage, setUserPerPage] = useState(ADMIN_ROWS_PER_PAGE);
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncSummary, setSyncSummary] = useState(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [resending, setResending] = useState(null);
  const resendPending = useRef(false);
  const [invitationFilter, setInvitationFilter] = useState('all');
  const [selectedUsers, setSelectedUsers] = useState(new Set());
  const [bulkSending, setBulkSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);
  const toolsMenu = useRef(null);
  useEffect(() => {
    const closeTools = event => {
      const menu = toolsMenu.current;
      if (!menu?.open) return;
      if (event.type === 'keydown' && event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary')?.focus();
      } else if (event.type === 'pointerdown' && !menu.contains(event.target)) {
        menu.open = false;
      }
    };
    document.addEventListener('pointerdown', closeTools);
    document.addEventListener('keydown', closeTools);
    return () => {
      document.removeEventListener('pointerdown', closeTools);
      document.removeEventListener('keydown', closeTools);
    };
  }, []);
  const bulkStop = useRef(false);
  const bulkPending = useRef(false);
  useEffect(() => () => { bulkStop.current = true; }, []);

  const usersPending = useRef(false);
  const auditPending = useRef(false);
  const fetchUsers = useCallback(async () => {
    if (usersPending.current) return;
    usersPending.current = true;
    setLoading(true);
    try {
      const res = await api.get("/users");
      setUsers(newestUsersFirst(res.data.data || []));
    } catch (err) {
      toast.error("Error", {
        description: err.response?.data?.message || "Failed to load users",
      });
    } finally {
      setLoading(false);
      usersPending.current = false;
    }
  }, []);

  const showNewUsers = () => {
    setUserPage(1);
    fetchUsers();
  };

  const fetchAudit = useCallback(async () => {
    if (auditPending.current) return;
    auditPending.current = true;
    try {
      const res = await api.get("/activity", { params: { limit: 200 } });
      setAudit(res.data.data || []);
    } catch {
      /* Live presence still works if access history is unavailable. */
    } finally {
      auditPending.current = false;
    }
  }, []);

  useEffect(() => {
    fetchUsers();
    fetchAudit();
  }, [fetchUsers, fetchAudit]);

  // Per-email last login/logout from the audit trail (persistent,
  // survives server restarts — unlike socket lastSeen).
  const lastActivity = useMemo(() => {
    const map = {};
    audit.forEach((log) => {
      if (!map[log.email]) map[log.email] = {};
      if (log.action === "login" && !map[log.email].login) {
        map[log.email].login = log.createdAt;
      }
      if (log.action === "logout" && !map[log.email].logout) {
        map[log.email].logout = log.createdAt;
      }
    });
    return map;
  }, [audit]);

  // ---- CAIS sync (one-click live pull) ----
  // One-click live pull from the CAIS API — loading, then stored.
  const runCaisSync = async () => {
    setSyncLoading(true);
    setSyncSummary(null);
    try {
      const res = await api.post("/users/sync", { source: "cais" });
      setSyncSummary(res.data.data);
      fetchUsers();
    } catch (err) {
      toast.error("Error", {
        description:
          err.response?.data?.message ||
          "CAIS sync failed. Check CAIS_API_URL in Server/.env",
      });
    } finally {
      setSyncLoading(false);
    }
  };

  const closeSync = () => {
    setSyncOpen(false);
    setSyncSummary(null);
  };

  const resendInvitation = async (member) => {
    if (resendPending.current || bulkPending.current) return;
    resendPending.current = true;
    setResending(member.authId);
    try {
      const response = await api.post(`/users/${member.authId}/invitation`);
      const sent = response.data.data.invitationDelivery === "accepted";
      if (sent)
        toast.success("Invitation sent", {
          description: response.data.message,
        });
      else
        toast.error("Invitation not sent", {
          description: response.data.message,
        });
      fetchUsers();
    } catch (error) {
      toast.error("Unable to send invitation", {
        description: error.response?.data?.message || "Please try again later.",
      });
    } finally {
      resendPending.current = false;
      setResending(null);
    }
  };

  const counts = useMemo(() => {
    const visible = users.filter((u) => u.role !== Roles.ADMIN);
    const c = { all: visible.length, alumni: 0, student: 0 };
    visible.forEach((u) => {
      if (u.role === Roles.STUDENT) c.student += 1;
      else c.alumni += 1;
    });
    return c;
  }, [users]);

  const filtered = users.filter((u) => {
    if (u.role === Roles.ADMIN) return false;
    const haystack = [
      u.name,
      u.email,
      u.studentId,
      u.alumniId,
      u.firstName,
      u.middleName,
      u.lastName,
      u.sex,
      u.program,
      u.graduationAcademicYear,
      u.yearLevel,
      u.section,
      u.academicStatus,
      u.contactNumber,
      u.address,
      u.birthday,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const matchesQuery = haystack.includes(query.toLowerCase());
    const matchesRole = (u.role || Roles.ALUMNI) === roleFilter;
    return matchesQuery && matchesRole && (sourceFilter === 'all' || userSource(u) === sourceFilter)
      && (invitationFilter === 'all' || invitationState(u) === invitationFilter);
  });

  // Reset to first page when filters change.
  useEffect(() => {
    setUserPage(1);
    setSelectedUsers(new Set());
  }, [query, roleFilter, sourceFilter, invitationFilter]);

  const isAlumni = roleFilter === Roles.ALUMNI;
  const hasInvitationActions = filtered.some(member => member.invitationStatus && member.invitationStatus !== 'completed');
  const columnWidths = {
    ...USER_COLUMN_WIDTHS,
    actions: isAlumni ? (hasInvitationActions ? 420 : 240) : (hasInvitationActions ? 300 : 120),
  };
  const columns = [{ id: 'selection', header: '', meta: { headerClassName: 'px-4 py-3' } }, ...(isAlumni ? ALUMNI_COLUMNS : USER_COLUMNS)];
  const usersTable = useReactTable({
    data: filtered,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getRowId: (row) => String(row._id ?? row.authId ?? row.email),
    autoResetPageIndex: false,
    state: {
      pagination: {
        pageIndex: Math.min(
          userPage - 1,
          Math.max(0, Math.ceil(filtered.length / userPerPage) - 1),
        ),
        pageSize: userPerPage,
      },
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function"
          ? updater(usersTable.getState().pagination)
          : updater;
      setUserPage(next.pageIndex + 1);
      setUserPerPage(next.pageSize);
    },
  });
  const totalUserPages = Math.max(1, usersTable.getPageCount());
  const pagedUsers = usersTable.getRowModel().rows.map((row) => row.original);
  const selectableUsers = filtered.filter(canInvite);
  const selectedMembers = selectableUsers.filter(member => selectedUsers.has(String(member.authId)));
  const toggleMembers = (members, checked) => setSelectedUsers(previous => {
    const next = new Set(previous);
    members.forEach(member => checked ? next.add(String(member.authId)) : next.delete(String(member.authId)));
    return next;
  });
  const sendSelectedInvitations = async () => {
    if (bulkPending.current || resendPending.current || !selectedMembers.length) return;
    bulkPending.current = true;
    bulkStop.current = false;
    setBulkSending(true);
    setBulkResult(null);
    const members = [...selectedMembers];
    setBulkProgress({ processed: 0, total: members.length, waiting: 0 });
    try {
      const results = await sendInvitationQueue(members, {
        send: member => api.post(`/users/${member.authId}/invitation`),
        stopped: () => bulkStop.current,
        wait: async milliseconds => {
          const until = Date.now() + milliseconds;
          while (!bulkStop.current && Date.now() < until) await new Promise(resolve => setTimeout(resolve, Math.min(500, until - Date.now())));
        },
        onProgress: setBulkProgress,
      });
      const sent = results.filter(result => result.sent);
      setSelectedUsers(previous => {
        const next = new Set(previous);
        sent.forEach(result => next.delete(String(result.authId)));
        return next;
      });
      setBulkResult({ sent: sent.length, failed: results.filter(result => !result.sent), remaining: members.length - results.length });
      await fetchUsers();
    } finally {
      bulkPending.current = false;
      setBulkSending(false);
      setBulkProgress(null);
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
          title="Users"
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="workspace-page admin-users mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          <PageHeader
            title="Users"
            description="Manage community members and view their account status."
          />
          <AdminStatGrid columns={3} label="User summaries">
            {[
              {
                label: "Total Users",
                value: counts.all,
                icon: UsersIcon,
                caption: "community members",
                detail: `${counts.alumni.toLocaleString()} alumni / ${counts.student.toLocaleString()} students`,
              },
              {
                label: "Alumni",
                value: counts.alumni,
                icon: GraduationCap,
                filter: Roles.ALUMNI,
                caption: "registered alumni",
                detail: "View alumni accounts",
              },
              {
                label: "Students",
                value: counts.student,
                icon: BookOpen,
                filter: Roles.STUDENT,
                caption: "registered students",
                detail: "View student accounts",
              },
            ].map(({ filter, ...item }, index) => (
              <AdminStatCard
                key={item.label}
                {...item}
                featured={index === 0}
                loading={loading}
                selected={roleFilter === filter}
                onClick={
                  filter
                    ? () => {
                        setRoleFilter(filter);
                        setUserPage(1);
                      }
                    : undefined
                }
              />
            ))}
          </AdminStatGrid>

          <>
            {/* Table card */}
            <div className="admin-panel admin-data-table overflow-hidden">
              <div className="admin-toolbar users-primary-toolbar">
                <div className="relative users-search">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                  <input
                    value={query}
                    disabled={bulkSending}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search users..."
                    aria-label="Search users"
                    className="h-10 w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 pl-9 pr-3 text-[12.5px] outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/15"
                  />
                </div>
                <div className="users-primary-actions">
                  <AdminTabs
                    label="Filter users by role"
                    value={roleFilter}
                    onChange={(value) => {
                      setRoleFilter(value);
                      setUserPage(1);
                    }}
                    items={[
                      { id: Roles.ALUMNI, label: "Alumni" },
                      { id: Roles.STUDENT, label: "Student" },
                    ]}
                  />
                  <AdminButton onClick={() => setRegisterOpen(true)}>
                    <UserPlus size={15} />
                    Register user
                  </AdminButton>
                  <details className="users-more-actions" ref={toolsMenu}>
                    <summary>More actions <ChevronDown size={14} aria-hidden="true" /></summary>
                    <div className="users-actions-menu" onClick={() => { toolsMenu.current.open = false; }}>
                      <button type="button" onClick={() => setSyncOpen(true)}><DatabaseZap size={16} /> Sync CAIS</button>
                      <button type="button" onClick={() => setImportOpen(true)}><UserPlus size={16} /> Import users</button>
                      <button type="button" onClick={() => navigate('/admin/surveys/send?from=users')}><Mail size={16} /> Send tracer study</button>
                    </div>
                  </details>
                </div>
              </div>

              <div className="admin-users-bulk-toolbar">
                <div className="admin-users-filter-row">
                <AdminTabs
                  label="Filter users by source"
                  value={sourceFilter}
                  onChange={value => { setSourceFilter(value); setUserPage(1); setSelectedUsers(new Set()); }}
                  items={[
                    { id: 'all', label: 'All users' },
                    { id: 'imported', label: 'Imported / registered' },
                    { id: 'synced', label: 'Synced CAIS' },
                  ]}
                />
                <label className="admin-users-invitation-filter">Invitation status
                  <select value={invitationFilter} disabled={bulkSending} onChange={event => setInvitationFilter(event.target.value)}>
                    <option value="all">All users</option>
                    <option value="not_sent">Not invited</option>
                    <option value="accepted">Invitation sent</option>
                    <option value="expired">Invitation expired</option>
                    <option value="failed">Invitation failed</option>
                    <option value="pending">Invitation pending</option>
                    <option value="completed">Password set</option>
                    <option value="unavailable">No invitation available</option>
                  </select>
                </label>
                </div>
                {(selectedMembers.length > 0 || bulkSending) && (
                <div className="admin-users-bulk-action-row">
                <div className="admin-users-selection-actions">
                  <span>{selectedMembers.length} selected across all pages</span>
                  <AdminButton variant="secondary" disabled={bulkSending || loading || !selectableUsers.length} onClick={() => toggleMembers(selectableUsers, true)}>Select all {selectableUsers.length} matching users</AdminButton>
                  {selectedUsers.size > 0 && <button type="button" disabled={bulkSending} onClick={() => setSelectedUsers(new Set())}>Clear</button>}
                </div>
                <span className="admin-users-invitation-limit" title="Each administrator can send up to 200 invitations per day. The limit resets at midnight, Philippine time.">
                  <Mail size={14} aria-hidden="true" />
                  <span><strong>200 invitations/day per admin</strong><span className="admin-users-limit-reset">Resets at 12:00 AM (PH)</span></span>
                </span>
                <AdminButton disabled={bulkSending || loading || resending !== null || !selectedMembers.length} onClick={sendSelectedInvitations}>
                  <Mail size={15} /> {bulkSending ? 'Sending invitations...' : `Send invitations${selectedMembers.length ? ` (${selectedMembers.length})` : ''}`}
                </AdminButton>
                </div>
                )}
              </div>
              {bulkProgress && <div className="admin-users-bulk-feedback" role="status" aria-live="polite">
                <span>{bulkProgress.processed} of {bulkProgress.total} processed{bulkProgress.waiting ? ' · Waiting for the sending limit to reset...' : ''}</span>
                <button type="button" onClick={() => { bulkStop.current = true; }}>Stop remaining</button>
              </div>}
              {bulkResult && <div className="admin-users-bulk-feedback" role="status">
                <span>{bulkResult.sent} invitations accepted for delivery · {bulkResult.failed.length} unsuccessful{bulkResult.remaining ? ` · ${bulkResult.remaining} not processed` : ''}</span>
                {bulkResult.failed.length > 0 && <details><summary>View unsuccessful invitations</summary><ul>{bulkResult.failed.map(result => <li key={result.authId}>{result.email}: {result.reason}</li>)}</ul></details>}
              </div>}

              {loading ? (
                <ContentSkeleton
                  variant="table"
                  count={5}
                  label="Loading users..."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table
                    aria-label={isAlumni ? "Alumni" : "Students"}
                    className="admin-users-table w-full text-left text-[12.5px]"
                    style={{ minWidth: columns.reduce((width, column) => width + columnWidths[column.id || column.accessorKey], 0) }}
                  >
                    <colgroup>
                      {columns.map((column) => (
                        <col key={column.id || column.accessorKey} style={{ width: columnWidths[column.id || column.accessorKey] }} />
                      ))}
                    </colgroup>
                    <thead>
                      {usersTable.getHeaderGroups().map((group) => (
                        <tr
                          key={group.id}
                          className={
                            "border-b border-zinc-100 dark:border-zinc-800 text-[10.5px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500"
                          }
                        >
                          {group.headers.map((header) => (
                            <th
                              key={header.id}
                              scope="col"
                              colSpan={header.colSpan}
                              className={
                                header.column.columnDef.meta?.headerClassName
                              }
                            >
                              {header.column.id === 'selection' ? <input type="checkbox" className="admin-users-checkbox" aria-label="Select all matching users across all pages"
                                title="Select all matching users across all pages"
                                disabled={bulkSending || !selectableUsers.length}
                                checked={selectableUsers.length > 0 && selectedMembers.length === selectableUsers.length}
                                ref={element => { if (element) element.indeterminate = selectedMembers.length > 0 && selectedMembers.length < selectableUsers.length; }}
                                onChange={event => toggleMembers(selectableUsers, event.target.checked)} /> : header.isPlaceholder
                                ? null
                                : flexRender(
                                    header.column.columnDef.header,
                                    header.getContext(),
                                  )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>
                    <tbody>
                      {pagedUsers.map((u) => {
                        const meta =
                          ROLE_META[u.role] || ROLE_META[Roles.ALUMNI];
                        const RoleIcon = meta.icon;
                        const online = onlineIds.has(String(u.authId));
                        const seen = lastSeen[String(u.authId)];
                        const activity = lastActivity[u.email] || {};
                        // Offline fallback chain: live socket -> audit trail.
                        const offlineLabel = seen
                          ? `Last seen ${formatRelative(seen)}`
                          : activity.logout
                            ? `Offline since ${formatRelative(activity.logout)}`
                            : activity.login
                              ? `Last login ${formatRelative(activity.login)}`
                              : "Never logged in";
                        return (
                          <tr
                            key={u._id}
                            className="border-b border-zinc-50 dark:border-zinc-800 last:border-0 hover:bg-zinc-50 dark:hover:bg-zinc-800 dark:bg-zinc-800/60"
                          >
                            <td className="px-4 py-3">
                              <input type="checkbox" className="admin-users-checkbox" aria-label={`Select ${u.name || u.email}`}
                                title={canInvite(u) ? 'Select for invitation' : 'Invitation unavailable or password already set'}
                                disabled={bulkSending || !canInvite(u)} checked={canInvite(u) && selectedUsers.has(String(u.authId))}
                                onChange={event => toggleMembers([u], event.target.checked)} />
                            </td>
                            <td className="px-5 py-3 font-medium text-zinc-800 dark:text-zinc-100">
                              {(isAlumni ? u.alumniId || u.studentId : u.studentId) || "—"}
                            </td>
                            {isAlumni && (
                              <td
                                className="px-5 py-3 text-zinc-600 dark:text-zinc-300"
                                title={u.name}
                              >
                                {u.lastName || "—"}
                              </td>
                            )}
                            <td className="px-5 py-3 font-semibold text-zinc-800 dark:text-zinc-100 whitespace-nowrap min-w-[200px]">
                              {(isAlumni ? u.firstName : u.name) || "—"}

                            </td>
                            {isAlumni && (
                              <>
                                <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                                  {u.middleName || "—"}
                                </td>
                                <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                                  {u.sex || "—"}
                                </td>
                              </>
                            )}
                            {isAlumni && <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                              {u.graduationAcademicYear || 'Unassigned'}
                            </td>}
                            <td data-column="program" className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                              {u.program || "—"}
                            </td>
                            {!isAlumni && (
                              <>
                                <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                                  {u.yearLevel || "—"}
                                </td>
                                <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                                  {u.section || "—"}
                                </td>
                                <td className="px-5 py-3">
                                  <span className="inline-block rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
                                    {u.academicStatus || "—"}
                                  </span>
                                </td>
                              </>
                            )}
                            <td className="px-5 py-3 text-zinc-500 dark:text-zinc-400">
                              {u.email}
                            </td>
                            <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                              {u.contactNumber || "—"}
                            </td>
                            <td data-column="address" className="px-5 py-3 text-zinc-600 dark:text-zinc-300">
                              {u.address || "\u2014"}
                            </td>
                            <td className="px-5 py-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                              {formatBirthday(u.birthday)}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-wide ring-1 ${meta.style}`}
                              >
                                <RoleIcon className="h-3 w-3" />
                                {u.role || Roles.ALUMNI}
                              </span>
                            </td>
                            <td className="px-5 py-3">
                              {online ? (
                                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-brand">
                                  <Circle className="h-2 w-2 fill-current text-brand dark:text-brand" />
                                  Active now
                                </span>
                              ) : (
                                <span className="text-[11.5px] text-zinc-400 dark:text-zinc-500">
                                  {offlineLabel}
                                </span>
                              )}
                            </td>
                            <td data-column="invitation" className="px-5 py-3">
                              {u.invitationStatus ? (
                                <div className="admin-user-invitation">
                                  <span
                                    className={`admin-invitation-badge ${u.invitationStatus === "failed" ? "is-failed" : ""}`}
                                  >
                                    {u.invitationStatus === "not_sent"
                                      ? "Not invited"
                                      : u.invitationStatus === "completed"
                                      ? "Password set"
                                      : u.invitationStatus === "failed"
                                        ? "Invitation failed"
                                        : u.invitationStatus === "accepted"
                                          ? new Date(
                                              u.invitationExpiresAt,
                                            ).getTime() < Date.now()
                                            ? "Invitation expired"
                                            : "Invited · password pending"
                                          : "Invitation pending"}
                                  </span>
                                </div>
                              ) : <span className="text-zinc-400 dark:text-zinc-500">—</span>}
                            </td>
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-3 whitespace-nowrap">
                                <AdminButton variant="secondary" onClick={() => { setEditingUser(u); }} aria-label={`Edit ${u.name}`}>
                                  <Pencil size={14} /> Edit
                                </AdminButton>
                                {u.invitationStatus && u.invitationStatus !== "completed" && (
                                  <AdminButton variant="secondary"
                                    disabled={resending !== null || bulkSending}
                                    onClick={() => resendInvitation(u)}
                                    aria-label={`${u.invitationStatus === "not_sent" ? "Send" : "Resend"} invitation to ${u.name}`}>
                                    <Mail size={13} />
                                    {resending === u.authId ? "Sending..."
                                      : u.invitationStatus === "not_sent" ? "Send invitation" : "Resend invitation"}
                                  </AdminButton>
                                )}
                                {u.role === Roles.ALUMNI && u.authId && <AdminButton onClick={() => navigate(`/admin/surveys/send?from=users&authId=${encodeURIComponent(u.authId)}`)} aria-label={`Send tracer study to ${u.name}`}><Mail size={14} /> Send study</AdminButton>}
                                </div>
                              </td>
                          </tr>
                        );
                      })}
                      {filtered.length === 0 && (
                        <tr>
                          <td
                            colSpan={columns.length}
                            className="px-5 py-8 text-center text-zinc-400 dark:text-zinc-500"
                          >
                            <div className="flex flex-col items-center gap-3" role="status">
                              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800 dark:text-zinc-500">
                                <UsersIcon size={24} strokeWidth={1.5} aria-hidden="true" />
                              </span>
                              <span className="font-medium">No users found.</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <DataPagination
                page={Math.min(userPage, totalUserPages)}
                totalPages={totalUserPages}
                onPageChange={(value) => usersTable.setPageIndex(value - 1)}
                perPage={userPerPage}
                onPerPageChange={(pageSize) =>
                  usersTable.setPagination({ pageIndex: 0, pageSize })
                }
                totalItems={filtered.length}
                itemLabel="users"
              />
            </div>

            {/* CAIS sync modal */}
            {editingUser && <EditUserDialog member={editingUser}
              onClose={() => setEditingUser(null)}
              onSaved={(message) => {
                setEditingUser(null);
                toast.success('User updated', { description: message });
                fetchUsers();
              }} />}
            {registerOpen && (
              <RegisterUserDialog
                initialRole={roleFilter}
                onClose={() => setRegisterOpen(false)}
                onRegistered={showNewUsers}
              />
            )}
            {importOpen && <ImportUsersDialog initialRole={roleFilter} onClose={() => setImportOpen(false)} onImported={showNewUsers} />}
            {syncOpen && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                onClick={closeSync}
              >
                <div
                  className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 p-5 shadow-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h2 className="admin-section-title flex items-center gap-2 text-[15px] font-extrabold text-zinc-900 dark:text-zinc-100">
                    <RefreshCw
                      className={`h-4 w-4 text-brand dark:text-brand ${syncLoading ? "animate-spin" : ""}`}
                    />
                    Sync from CAIS
                  </h2>
                  <p className="mt-0.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                    Pulls all records live from the CAIS API and stores them in
                    SielAlumniLink. New accounts get no password — they sign in
                    via magic link.
                  </p>

                  {!syncSummary && !syncLoading && (
                    <button
                      type="button"
                      onClick={runCaisSync}
                      className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand text-[13.5px] font-bold text-white shadow-sm transition hover:bg-brand"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Sync Now
                    </button>
                  )}

                  {syncLoading && (
                    <div className="mt-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800 py-4">
                      <GraduationCapLoader
                        fullScreen={false}
                        compact
                        label="Syncing records from CAIS"
                      />
                      <p className="text-center text-[11px] text-zinc-500 dark:text-zinc-400">
                        Fetching records and storing them
                      </p>
                    </div>
                  )}

                  {syncSummary && (
                    <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                      {[
                        ["Total", syncSummary.total],
                        ["Create", syncSummary.created],
                        ["Update", syncSummary.updated],
                        ["Skip", syncSummary.skipped?.length || 0],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="rounded-xl bg-zinc-50 dark:bg-zinc-800 px-2 py-2.5"
                        >
                          <p className="text-lg font-extrabold text-zinc-900 dark:text-zinc-100">
                            {value}
                          </p>
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                            {label}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {syncSummary?.skipped?.length > 0 && (
                    <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto rounded-xl bg-red-50/60 p-2.5 text-[11px] text-red-600">
                      {syncSummary.skipped.slice(0, 20).map((s, i) => (
                        <li key={i}>
                          {s.email || "(no email)"} — {s.reason}
                        </li>
                      ))}
                      {syncSummary.skipped.length > 20 && (
                        <li>…and {syncSummary.skipped.length - 20} more</li>
                      )}
                    </ul>
                  )}

                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={closeSync}
                      className="h-10 flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 text-[13px] font-bold text-zinc-600 dark:text-zinc-300 transition hover:bg-zinc-50 dark:hover:bg-zinc-800 dark:bg-zinc-800"
                    >
                      {syncSummary ? "Done" : "Close"}
                    </button>
                    {syncSummary && (
                      <button
                        type="button"
                        onClick={() => {
                          setSyncSummary(null);
                          runCaisSync();
                        }}
                        className="h-10 flex-1 rounded-xl bg-brand text-[13px] font-bold text-white transition hover:bg-brand"
                      >
                        Sync Again
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        </main>
      </div>
    </div>
  );
}
