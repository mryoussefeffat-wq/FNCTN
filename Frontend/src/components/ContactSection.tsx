import { useState } from "react"
import emailjs from "@emailjs/browser"
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from "../config/social"
import { subscribeToMailingList } from "../services/publicService"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function extractApiError(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "detail" in err &&
    typeof (err as { detail: unknown }).detail === "string"
  ) {
    return (err as { detail: string }).detail
  }
  if (err instanceof Error && err.message) return err.message
  return fallback
}

export default function ContactSection() {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    university: "",
    category: "Athlete / Team Registration",
    message: "",
  })
  const [submitted, setSubmitted] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Mailing list subscription state
  const [newsletterEmail, setNewsletterEmail] = useState("")
  const [newsletterLoading, setNewsletterLoading] = useState(false)
  const [newsletterError, setNewsletterError] = useState<string | null>(null)
  const [newsletterSuccess, setNewsletterSuccess] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formData.fullName.trim() || !formData.email.trim() || !formData.message.trim()) {
      return
    }

    const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID
    const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID
    const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY

    if (!serviceId || !templateId || !publicKey) {
      console.error("EmailJS environment variables are missing.")
      setErrorMessage("Configuration error: EmailJS environment variables are missing.")
      return
    }

    setIsSubmitting(true)
    setErrorMessage(null)

    const templateParams = {
      from_name: formData.fullName,
      user_name: formData.fullName,
      fullName: formData.fullName,
      from_email: formData.email,
      user_email: formData.email,
      email: formData.email,
      reply_to: formData.email,
      university: formData.university || "N/A",
      category: formData.category,
      message: formData.message,
    }

    try {
      await emailjs.send(serviceId, templateId, templateParams, publicKey)
      setSubmitted(true)
    } catch (error) {
      console.error("Failed to send message via EmailJS:", error)
      setErrorMessage(
        `Failed to send your message. Please try again or reach out to us on Instagram (${INSTAGRAM_HANDLE}).`,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleReset() {
    setFormData({
      fullName: "",
      email: "",
      university: "",
      category: "Athlete / Team Registration",
      message: "",
    })
    setSubmitted(false)
    setErrorMessage(null)
  }

  async function handleMailingListSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanEmail = newsletterEmail.trim()
    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      setNewsletterError("Please enter a valid email address.")
      return
    }

    setNewsletterLoading(true)
    setNewsletterError(null)
    try {
      const res = await subscribeToMailingList(cleanEmail, "operations_desk")
      setNewsletterSuccess(res.message || "You're subscribed to FNCTN updates.")
      setNewsletterEmail("")
    } catch (err) {
      setNewsletterError(
        extractApiError(err, "Could not complete your subscription right now. Please try again."),
      )
    } finally {
      setNewsletterLoading(false)
    }
  }

  return (
    <section
      id="contact"
      className="border-b border-[#1F1F24] bg-[#000000] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <div className="text-center">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-[#8E8E93]">
            Inquiries &amp; Partnerships
          </span>
          <h2 className="mt-1.5 text-2xl sm:text-4xl md:text-5xl font-bold text-[#A60E13] tracking-tight">
            CONTACT FNCTN
          </h2>
          <p className="mx-auto mt-2.5 max-w-xl text-xs sm:text-sm leading-relaxed text-white/80 font-normal">
            Have questions regarding collegiate tournament registration, brand sponsorships,
            spectator passes, or university delegation clearance? Get in touch with our operations desk.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Info Column: Operations Desk + Compact Mailing List Subscription */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Operations Desk Card */}
            <div className="rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 sm:p-6 backdrop-blur-md">
              <span className="font-mono text-[10px] uppercase font-bold text-[#A60E13]">
                Official Support Channels
              </span>
              <h3 className="mt-1 font-sans font-semibold text-lg sm:text-xl text-white">
                Operations Desk
              </h3>

              <div className="mt-4 space-y-3.5 text-xs">
                {/* Email */}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#000000] border border-[#1F1F24] text-sm text-[#A60E13]">
                    ✉️
                  </span>
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] text-[#8E8E93] uppercase">
                      Email Inquiries
                    </span>
                    <a
                      href="mailto:support@fnctn.sports.eg"
                      className="font-semibold text-white hover:text-[#A60E13] transition break-all"
                    >
                      support@fnctn.sports.eg
                    </a>
                  </div>
                </div>

                {/* Phone / WhatsApp */}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#000000] border border-[#1F1F24] text-sm text-[#A60E13]">
                    📞
                  </span>
                  <div>
                    <span className="block font-mono text-[10px] text-[#8E8E93] uppercase">
                      Hotline &amp; WhatsApp Desk
                    </span>
                    <a
                      href="https://wa.me/201005549922"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-white hover:text-[#A60E13] transition font-mono"
                    >
                      +20 (100) 554-9922
                    </a>
                  </div>
                </div>

                {/* Working Hours */}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#000000] border border-[#1F1F24] text-sm text-[#A60E13]">
                    🕒
                  </span>
                  <div>
                    <span className="block font-mono text-[10px] text-[#8E8E93] uppercase">
                      Working Hours
                    </span>
                    <p className="text-white mt-0.5 leading-snug">
                      Sunday – Thursday: 9:00 AM – 6:00 PM <br />
                      <span className="font-mono text-[11px] text-[#A60E13] font-bold">
                        Matchday operations desk active 24/7
                      </span>
                    </p>
                  </div>
                </div>

                {/* Instagram */}
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#000000] border border-[#1F1F24] text-sm text-[#A60E13]">
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                    </svg>
                  </span>
                  <div className="min-w-0">
                    <span className="block font-mono text-[10px] text-[#8E8E93] uppercase">
                      Instagram
                    </span>
                    <a
                      href={INSTAGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-white hover:text-[#A60E13] transition break-all"
                    >
                      {INSTAGRAM_HANDLE}
                    </a>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Subscribe to Mailing List Card (Directly under Operations Desk) */}
            <div className="rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-sans font-semibold text-sm text-white">
                  Subscribe to Our Mailing List
                </h3>
                <span className="font-mono text-[9px] uppercase font-bold text-[#A60E13]">
                  Updates
                </span>
              </div>

              {newsletterSuccess ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs">
                  <span className="text-emerald-300 font-medium truncate">
                    ✓ {newsletterSuccess}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNewsletterSuccess(null)}
                    className="shrink-0 font-mono text-[10px] text-[#8E8E93] hover:text-white cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              ) : (
                <form onSubmit={handleMailingListSubmit} className="mt-2.5 space-y-2" noValidate>
                  <div className="flex gap-2">
                    <label htmlFor="fnctn-mailing-list-email" className="sr-only">
                      Email Address
                    </label>
                    <input
                      id="fnctn-mailing-list-email"
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(e) => {
                        setNewsletterEmail(e.target.value)
                        if (newsletterError) setNewsletterError(null)
                      }}
                      placeholder="you@university.edu.eg"
                      className="min-w-0 flex-1 rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-2 text-xs text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={newsletterLoading}
                      className="flex shrink-0 items-center justify-center rounded-xl bg-[#A60E13] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {newsletterLoading ? "..." : "Subscribe"}
                    </button>
                  </div>

                  {newsletterError && (
                    <p className="text-[11px] text-red-300">{newsletterError}</p>
                  )}
                </form>
              )}
            </div>
          </div>

          {/* Interactive Inquiry Form Column */}
          <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-6 sm:p-8 backdrop-blur-xl shadow-2xl">
            {!submitted ? (
              <div>
                <h3 className="font-sans font-semibold text-xl sm:text-2xl text-white">
                  Send Us a Message
                </h3>
                <p className="text-xs text-white/70 mt-1 font-normal">
                  Fill in your details below and our tournament coordination committee will get back to you.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Full Name */}
                    <div>
                      <label className="block font-mono text-[11px] font-bold uppercase text-[#8E8E93] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.fullName}
                        onChange={(e) =>
                          setFormData({ ...formData, fullName: e.target.value })
                        }
                        placeholder="e.g. Omar Hassan"
                        className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-base sm:text-xs text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none"
                      />
                    </div>

                    {/* Email */}
                    <div>
                      <label className="block font-mono text-[11px] font-bold uppercase text-[#8E8E93] mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                        placeholder="name@university.edu.eg"
                        className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-base sm:text-xs text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* University / Organization */}
                    <div>
                      <label className="block font-mono text-[11px] font-bold uppercase text-[#8E8E93] mb-1">
                        University or Organization
                      </label>
                      <input
                        type="text"
                        value={formData.university}
                        onChange={(e) =>
                          setFormData({ ...formData, university: e.target.value })
                        }
                        placeholder="e.g. Cairo University / AUC / Sponsor"
                        className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-base sm:text-xs text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none"
                      />
                    </div>

                    {/* Inquiry Category */}
                    <div>
                      <label className="block font-mono text-[11px] font-bold uppercase text-[#8E8E93] mb-1">
                        Inquiry Category
                      </label>
                      <select
                        value={formData.category}
                        onChange={(e) =>
                          setFormData({ ...formData, category: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-base sm:text-xs text-white focus:border-[#A60E13] focus:outline-none"
                      >
                        <option value="Athlete / Team Registration">
                          Athlete / Team Registration
                        </option>
                        <option value="Sponsorship & Brand Booths">
                          Sponsorship &amp; Brand Booths
                        </option>
                        <option value="Spectator Passes & Ticketing">
                          Spectator Passes &amp; Ticketing
                        </option>
                        <option value="Media & Press Accreditation">
                          Media &amp; Press Accreditation
                        </option>
                        <option value="General Question">General Question</option>
                      </select>
                    </div>
                  </div>

                  {/* Message */}
                  <div>
                    <label className="block font-mono text-[11px] font-bold uppercase text-[#8E8E93] mb-1">
                      Your Message *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={formData.message}
                      onChange={(e) =>
                        setFormData({ ...formData, message: e.target.value })
                      }
                      placeholder="Please describe your question, proposed partnership, or tournament inquiry..."
                      className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-base sm:text-xs text-white placeholder-[#8E8E93]/60 focus:border-[#A60E13] focus:outline-none"
                    />
                  </div>

                  {/* Error Alert */}
                  {errorMessage && (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                      {errorMessage}
                    </div>
                  )}

                  {/* Submit Button */}
                  <div className="mt-2 flex items-center justify-end border-t border-[#1F1F24] pt-3">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#A60E13] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-[#BF1218] active:scale-95 shadow-md shadow-[#A60E13]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span>{isSubmitting ? "Sending..." : "Send Message"}</span>
                      {isSubmitting ? (
                        <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      ) : (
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
                      )}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* Success Confirmation */
              <div className="py-8 text-center flex flex-col items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#A60E13]/20 text-[#A60E13] text-3xl border border-[#A60E13]/50 mb-3 shadow-lg">
                  ✓
                </div>
                <h3 className="font-sans font-semibold text-2xl text-white">Message Dispatched!</h3>
                <p className="mt-2 text-xs text-white/80 max-w-md leading-relaxed font-normal">
                  Thank you, <strong>{formData.fullName}</strong>. Your inquiry regarding{" "}
                  <strong>{formData.category}</strong> has been logged with the FNCTN committee desk. A representative will contact you at <strong>{formData.email}</strong> shortly.
                </p>

                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-6 rounded-xl border border-[#1F1F24] bg-[#000000] px-6 py-2.5 font-mono text-xs font-bold uppercase text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer"
                >
                  Okay
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
