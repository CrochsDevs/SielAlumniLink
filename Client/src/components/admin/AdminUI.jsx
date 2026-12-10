import { createElement, useId } from "react";
import { Link } from "react-router-dom";
import "./AdminUI.css";

export function AdminButton({ to, variant = "primary", className = "", type = "button", children, ...props }) {
  const Component = to ? Link : "button";
  return <Component {...(to ? { to } : { type })} {...props} className={`admin-button admin-button-${variant} ${className}`}>{children}</Component>;
}

export function AdminTabs({ items, value, onChange, label, className = "" }) {
  return <nav aria-label={label} className={`admin-tabs ${className}`}>
    {items.map(item => <button key={item.id} type="button" aria-label={item.ariaLabel} aria-pressed={value === item.id} onClick={() => onChange(item.id)}>
      {item.icon && createElement(item.icon, { size: 14, "aria-hidden": true })}
      <span>{item.label}</span>
      {item.count != null && <span className="admin-tab-count">{item.count}</span>}
      {item.badge && <span className="admin-tab-badge">{item.badge}</span>}
    </button>)}
  </nav>;
}

export function AdminStatGrid({ columns = 3, children, label = "Summary statistics", className = "" }) {
  return <div aria-label={label} className={`admin-stat-grid ${className}`} style={{ "--stat-columns": columns, "--stat-tablet-columns": Math.min(columns, 2) }}>{children}</div>;
}

export function AdminSummaryCards({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map(({ label, value, detail }) => (
        <div key={label} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-900">
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
          <dd className="mt-1 break-words text-2xl font-bold tabular-nums text-zinc-800 dark:text-zinc-100">
            {value}
            {detail && <span className="mt-1 block text-xs font-normal text-zinc-500 dark:text-zinc-400">{detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AdminSwitch({ label, description, checked, onChange, disabled = false }) {
  const id = useId();
  return <button type="button" role="switch" aria-checked={checked} aria-labelledby={`${id}-label`} aria-describedby={description ? `${id}-description` : undefined} disabled={disabled} onClick={() => onChange(!checked)} className="admin-switch">
    <span className="admin-switch-copy">
      <span id={`${id}-label`} className="admin-switch-label">{label}</span>
      {description && <span id={`${id}-description`} className="admin-switch-description">{description}</span>}
    </span>
    <span className="admin-switch-track" aria-hidden="true"><span className="admin-switch-thumb" /></span>
  </button>;
}
