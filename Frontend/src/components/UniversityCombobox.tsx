import { useState, useRef, useEffect, useMemo } from "react"
import {
  EGYPTIAN_UNIVERSITIES,
  OTHER_UNIVERSITY_OPTION,
} from "../data/egyptianUniversities"

interface UniversityComboboxProps {
  value: string
  onChange: (value: string) => void
  options?: readonly string[]
  placeholder?: string
  allowOther?: boolean
  includeAllOption?: boolean
  allOptionLabel?: string
  id?: string
  className?: string
}

/**
 * Dark-arena (#0B0B0D / #A60E13) searchable combobox for selecting Egyptian universities.
 * Supports instant filtering, keyboard navigation, and mobile-friendly tap targets.
 */
export default function UniversityCombobox({
  value,
  onChange,
  options = EGYPTIAN_UNIVERSITIES,
  placeholder = "Search or select university...",
  allowOther = false,
  includeAllOption = false,
  allOptionLabel = "All Universities",
  id,
  className = "",
}: UniversityComboboxProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const fullList = useMemo(() => {
    const base = [...options]
    if (
      value &&
      value !== "ALL" &&
      value !== OTHER_UNIVERSITY_OPTION &&
      !base.includes(value)
    ) {
      base.unshift(value)
    }
    if (allowOther && !base.includes(OTHER_UNIVERSITY_OPTION)) {
      base.push(OTHER_UNIVERSITY_OPTION)
    }
    return base
  }, [options, value, allowOther])

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matches = !q
      ? fullList
      : fullList.filter((u) => u.toLowerCase().includes(q))

    if (includeAllOption) {
      const showAll = !q || allOptionLabel.toLowerCase().includes(q)
      return showAll ? ["ALL", ...matches] : matches
    }
    return matches
  }, [fullList, query, includeAllOption, allOptionLabel])

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
        setQuery("")
      }
    }
    document.addEventListener("mousedown", handleOutsideClick)
    return () => document.removeEventListener("mousedown", handleOutsideClick)
  }, [])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, open])

  const displayLabel =
    value === "ALL" ? allOptionLabel : value || placeholder

  function selectOption(opt: string) {
    onChange(opt)
    setOpen(false)
    setQuery("")
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length,
      )
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActiveIndex((prev) =>
        filteredOptions.length === 0
          ? 0
          : (prev - 1 + filteredOptions.length) % filteredOptions.length,
      )
    } else if (e.key === "Enter") {
      e.preventDefault()
      const chosen = filteredOptions[activeIndex]
      if (chosen) selectOption(chosen)
    } else if (e.key === "Escape") {
      e.preventDefault()
      setOpen(false)
      setQuery("")
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev
            if (next) {
              setTimeout(() => inputRef.current?.focus(), 0)
            }
            return next
          })
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-left text-sm transition cursor-pointer ${
          open
            ? "border-[#A60E13] bg-[#0B0B0D] ring-1 ring-[#A60E13]/40"
            : "border-[#1F1F24] bg-[#000000] hover:border-white/25"
        }`}
      >
        <span className={`truncate ${value ? "text-white" : "text-[#8E8E93]"}`}>
          {displayLabel}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          className={`shrink-0 text-[#8E8E93] transition-transform ${open ? "rotate-180 text-[#A60E13]" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-2xl border border-[#27272E] bg-[#0B0B0D] shadow-2xl shadow-black/80">
          {/* Search Input */}
          <div className="border-b border-[#1F1F24] p-2">
            <div className="relative flex items-center">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="pointer-events-none absolute left-3 text-[#8E8E93]"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type university name or acronym (e.g. AUC, GUC, Cairo)..."
                className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] py-2 pl-9 pr-3 text-xs text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
              />
            </div>
          </div>

          {/* Filtered Results */}
          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 text-xs"
          >
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-4 text-center font-mono text-[11px] text-[#8E8E93]">
                No universities match &quot;{query}&quot;
              </li>
            ) : (
              filteredOptions.map((opt, idx) => {
                const label = opt === "ALL" ? allOptionLabel : opt
                const isSelected = value === opt
                const isHighlighted = idx === activeIndex
                return (
                  <li key={opt} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectOption(opt)}
                      className={`flex min-h-[38px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition cursor-pointer ${
                        isSelected
                          ? "bg-[#A60E13]/20 font-semibold text-white"
                          : isHighlighted
                            ? "bg-[#18181D] text-white"
                            : "text-[#D1D1D6] hover:bg-[#18181D]"
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      {isSelected && (
                        <span className="shrink-0 font-mono text-[11px] font-bold text-[#A60E13]">
                          ✓
                        </span>
                      )}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
