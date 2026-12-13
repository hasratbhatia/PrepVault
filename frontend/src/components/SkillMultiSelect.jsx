import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { SKILLS_BY_DOMAIN } from "../constants/options";

export default function SkillMultiSelect({
  domain,
  selectedSkills = [],
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const availableSkills = [
    ...new Set([...(SKILLS_BY_DOMAIN[domain] || []), ...selectedSkills]),
  ];

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const toggleSkill = (skill) => {
    if (selectedSkills.includes(skill)) {
      onChange(selectedSkills.filter((s) => s !== skill));
    } else {
      onChange([...selectedSkills, skill]);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={!domain}
        onClick={() => setOpen((prev) => !prev)}
        className="mt-1 flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-left text-sm text-white focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={selectedSkills.length === 0 ? "text-slate-400" : "text-white"}>
          {!domain
            ? "Select Target Job Role first to choose skills"
            : selectedSkills.length === 0
              ? `Select skills for ${domain}`
              : `${selectedSkills.length} skill${selectedSkills.length > 1 ? "s" : ""} selected`}
        </span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && domain && (
        <div className="absolute z-30 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 p-2 shadow-xl">
          <div className="mb-1.5 flex items-center justify-between border-b border-slate-800 px-2 pb-1.5 text-[11px] text-slate-400">
            <span>{domain} Skills (select multiple)</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="font-semibold text-indigo-400 hover:underline"
            >
              Done
            </button>
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            {availableSkills.map((skill) => {
              const checked = selectedSkills.includes(skill);
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleSkill(skill)}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    checked
                      ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/40"
                      : "text-slate-300 hover:bg-slate-900 border border-transparent"
                  }`}
                >
                  <span>{skill}</span>
                  {checked && <Check className="h-3.5 w-3.5 text-indigo-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selectedSkills.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {selectedSkills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs text-indigo-200"
            >
              <span>{skill}</span>
              <button
                type="button"
                aria-label={`Remove ${skill}`}
                onClick={() => toggleSkill(skill)}
                className="text-indigo-300 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
