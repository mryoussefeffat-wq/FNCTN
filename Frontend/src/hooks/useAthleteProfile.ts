/**
 * Hook: useAthleteProfile
 * Implements Tier B caching (2 min) for student athlete profile details,
 * with optimistic mutations for profile updates and document uploads.
 */

import { useState, useCallback } from "react"
import { useApiQuery } from "./useApi"
import {
  fetchAthleteProfile,
  updateAthleteProfile,
  uploadAthleteDocument,
} from "../services/athleteService"
import { CACHE_TIERS } from "../services/cacheManager"
import type { AthleteProfile } from "../types/participant"
import type { UpdateAthleteProfilePayload, DocumentUploadResponse } from "../types/api"

export interface UseAthleteProfileResult {
  profile: AthleteProfile | null
  loading: boolean
  isInitialLoading: boolean
  isSaving: boolean
  isUploading: boolean
  error: unknown
  updateProfile: (payload: UpdateAthleteProfilePayload) => Promise<AthleteProfile>
  uploadDocument: (
    file: File,
    documentType: "student_id" | "national_id_front" | "national_id_back",
  ) => Promise<DocumentUploadResponse>
  refetch: () => Promise<AthleteProfile | null>
}

export function useAthleteProfile(enabled = true): UseAthleteProfileResult {
  const {
    data: profile,
    loading,
    error,
    refetch,
    setData,
  } = useApiQuery<AthleteProfile>(["athlete", "profile"], fetchAthleteProfile, {
    staleTime: CACHE_TIERS.TIER_B,
    enabled,
  })

  const [isSaving, setIsSaving] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  const updateProfile = useCallback(
    async (payload: UpdateAthleteProfilePayload): Promise<AthleteProfile> => {
      setIsSaving(true)
      try {
        const updated = await updateAthleteProfile(payload)
        setData(updated)
        return updated
      } finally {
        setIsSaving(false)
      }
    },
    [setData],
  )

  const uploadDocument = useCallback(
    async (
      file: File,
      documentType: "student_id" | "national_id_front" | "national_id_back",
    ): Promise<DocumentUploadResponse> => {
      setIsUploading(true)
      try {
        const res = await uploadAthleteDocument(file, documentType)
        // Optimistically update document verification status in local profile state
        setData((prev) => {
          if (!prev) return prev
          const docTypeKey =
            documentType === "student_id" ? "studentIdDoc" : "nationalIdDoc"
          return {
            ...prev,
            [docTypeKey]: {
              ...prev[docTypeKey],
              status: res.verificationStatus,
              fileUrl: res.fileUrl,
              fileName: file.name,
              uploadedAt: new Date().toISOString(),
            },
            overallVerificationStatus: "under_review",
          }
        })
        return res
      } finally {
        setIsUploading(false)
      }
    },
    [setData],
  )

  return {
    profile,
    loading,
    isInitialLoading: loading && !profile,
    isSaving,
    isUploading,
    error,
    updateProfile,
    uploadDocument,
    refetch,
  }
}
