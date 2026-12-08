import type { AuthUser } from "../../../types/api"

interface AthleteUniversityAccessRestrictedProps {
  user: AuthUser
  onReturnToPortal: () => void
  onSwitchAccount: () => void
  onBackToLanding: () => void
}

export default function AthleteUniversityAccessRestricted({
  user,
  onReturnToPortal,
  onSwitchAccount,
  onBackToLanding,
}: AthleteUniversityAccessRestrictedProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#000000] px-4 py-12 font-sans text-white selection:bg-[#A60E13] selection:text-white">
      {/* Background glow and subtle collegiate grid */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(166,14,19,0.22),transparent)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(#1f1f24_1px,transparent_1px)] [background-size:24px_24px] opacity-25 pointer-events-none" />

      {/* Top back button */}
      <div className="fixed left-6 top-6 z-50">
        <button
          type="button"
          onClick={onBackToLanding}
          className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1F1F24] bg-[#0A0A0A]/90 px-4 py-2 font-mono text-xs text-white backdrop-blur-md transition hover:border-[#A60E13] hover:text-[#A60E13] shadow-2xl cursor-pointer active:scale-95"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>Back to Website</span>
        </button>
      </div>

      <div className="relative w-full max-w-lg rounded-3xl border border-[#1F1F24] bg-[#0A0A0A]/95 p-6 sm:p-9 shadow-2xl backdrop-blur-xl">
        {/* Institutional Restricted Badge */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-3xl shadow-lg shadow-amber-500/10">
            🔒
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <span>Institutional Access Restricted</span>
          </span>

          <h1 className="mt-3 font-sans text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Directorate Portal Restricted
          </h1>

          <p className="mt-2 text-xs sm:text-sm text-[#8E8E93] leading-relaxed">
            The University Directorate is reserved exclusively for accredited campus
            athletic directors and university registrars.
          </p>
        </div>

        {/* Active Athlete Account Card */}
        <div className="mt-6 rounded-2xl border border-[#1F1F24] bg-[#000000] p-4.5">
          <div className="flex items-center justify-between border-b border-[#1F1F24] pb-3 text-xs">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
              Active Session Detected
            </span>
            <span className="rounded-full bg-[#A60E13]/20 border border-[#A60E13]/40 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#A60E13]">
              Student Athlete
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#1F1F24] bg-[#1C1C1E] text-lg font-bold text-white">
              {user.fullName?.charAt(0)?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="truncate font-sans text-sm font-bold text-white">
                {user.fullName || "Student Athlete"}
              </h4>
              <p className="truncate font-mono text-xs text-[#8E8E93]">{user.email}</p>
            </div>
          </div>

          <div className="mt-3.5 rounded-xl bg-[#1C1C1E]/60 border border-white/5 p-3 text-[11px] text-[#8E8E93] leading-relaxed">
            You cannot access the university administrator login form while logged in
            as an athlete. Please return to your athlete hub or sign out to use an
            institutional account.
          </div>
        </div>

        {/* Action Controls */}
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onReturnToPortal}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-5 py-3 font-mono text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-[#A60E13]/30 transition hover:bg-[#BF1218] active:scale-[0.99] cursor-pointer"
          >
            <span>Return to Athlete Portal</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onSwitchAccount}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#1F1F24] bg-[#1C1C1E] px-5 py-3 font-mono text-xs font-semibold text-[#8E8E93] transition hover:border-[#8E8E93] hover:text-white active:scale-[0.99] cursor-pointer"
          >
            <span>Sign Out &amp; Switch Account</span>
          </button>
        </div>

        {/* Institutional Contact Footnote */}
        <p className="mt-6 text-center font-mono text-[10px] text-[#8E8E93]">
          Egyptian Universities Sports Federation (EUSF) &bull; Official Directorate
        </p>
      </div>
    </div>
  )
}
