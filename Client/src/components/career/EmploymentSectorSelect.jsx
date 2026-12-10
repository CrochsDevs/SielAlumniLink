import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export default function EmploymentSectorSelect({ options, value, onChange, disabled, className,
  label = "Employment sector", placeholder = "Select employment sector", searchLabel = "Search employment sectors", required = true,
  labelClassName = "block text-xs font-medium",
}) {
  const id = useId();
  const search = useRef(null);
  const list = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const searchable = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const term = searchable(query.trim());
  const filtered = options.filter(option => searchable(option || placeholder).includes(term));

  useEffect(() => {
    const container = list.current;
    const option = container?.children[active];
    if (!open || !option) return;
    if (option.offsetTop < container.scrollTop) container.scrollTop = option.offsetTop;
    const optionBottom = option.offsetTop + option.offsetHeight;
    if (optionBottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = optionBottom - container.clientHeight;
    }
  }, [active, open]);

  const openList = () => {
    if (open) return;
    setQuery("");
    setActive(Math.max(0, options.indexOf(value)));
    setOpen(true);
  };
  const choose = option => {
    onChange(option);
    setOpen(false);
    search.current?.focus();
  };
  const keyDown = event => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openList();
      else {
        setActive(previous => Math.max(0, Math.min(filtered.length - 1, previous + (event.key === "ArrowDown" ? 1 : -1))));
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (!open) openList();
      else if (filtered[active] !== undefined) choose(filtered[active]);
    }
  };

  return (
    <div className="relative min-w-0" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label id={`${id}-label`} htmlFor={`${id}-field`} className={labelClassName}>
        {label}{required && " *"}
      </label>
      <div
        className={`${className} flex items-center gap-2 focus-within:border-brand ${disabled ? "opacity-50" : ""} ${open ? "!rounded-b-none !shadow-none" : "focus-within:ring-2 focus-within:ring-brand/15"}`}
        onClick={event => {
          if (disabled || event.target === search.current) return;
          search.current?.focus();
          openList();
        }}
      >
        {open && <Search size={15} aria-hidden="true" className="pointer-events-none shrink-0 text-zinc-500" />}
        <input
          ref={search}
          id={`${id}-field`}
          type="text"
          role="combobox"
          aria-required={required}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={open && filtered[active] !== undefined ? `${id}-option-${active}` : undefined}
          autoComplete="off"
          disabled={disabled}
          placeholder={open ? searchLabel : placeholder}
          value={open ? query : value}
          onFocus={event => { if (!open) event.currentTarget.select(); }}
          onClick={openList}
          onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
          onKeyDown={keyDown}
          className="h-full w-full min-w-0 flex-1 truncate !rounded-none !border-0 !bg-transparent !p-0 !shadow-none focus:!outline-none focus:!ring-0"
        />
        <ChevronDown size={15} aria-hidden="true" className={`pointer-events-none shrink-0 ${open ? "rotate-180" : ""}`} />
      </div>
      {open && (
        <div className="overflow-hidden rounded-b-lg border border-t-0 border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
          <div ref={list} id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`} className="relative max-h-48 overflow-y-auto overscroll-contain p-1">
            {filtered.map((option, index) => (
              <button
                key={option}
                id={`${id}-option-${index}`}
                type="button"
                role="option"
                aria-selected={value === option}
                tabIndex={-1}
                onMouseDown={event => event.preventDefault()}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(option)}
                className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-xs ${active === index ? "bg-emerald-50 text-brand dark:bg-zinc-800" : "text-zinc-700 dark:text-zinc-200"}`}
              >
                <span>{option || placeholder}</span>
                {value === option && <Check size={14} className="shrink-0" />}
              </button>
            ))}
          </div>
          {!filtered.length && <p role="status" className="p-3 text-xs text-zinc-500">No matching options.</p>}
        </div>
      )}
    </div>
  );
}
