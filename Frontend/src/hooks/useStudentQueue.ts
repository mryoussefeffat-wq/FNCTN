/**
 * Hook: useStudentQueue
 * Implements Tier B caching (2 min) for registrar student ID verification queue
 * with optimistic card clearance decisions
 */

import { useCallback, useMemo } from "react"
import { useApiQuery, useApiMutation } from "./useApi"
import { fetchStudentQueue, submitStudentClearance } from "../services/universityService"
import { CACHE_TIERS } from "../services/cacheManager"
import { mapApiStudentToReview } from "../utils/universityAdapters"
import type { StudentClearancePayload, StudentIdQueueResponse } from "../types/api"
import type { UniversityStudentReview } from "../types/universityAdmin"

export function useStudentQueue(universityId?: string | null, enabled = true) {
  const effectiveId = universityId || undefined

  const query = useApiQuery<StudentIdQueueResponse>(
    ["university", "students", effectiveId || "all"],
    () => fetchStudentQueue(effectiveId),
    {
      staleTime: CACHE_TIERS.TIER_B,
      enabled,
    },
  )

  const clearanceMutation = useApiMutation(
    (args: { studentId: string; payload: StudentClearancePayload }) =>
      submitStudentClearance(args.studentId, args.payload),
    {
      invalidateKeys: [["university", "students", effectiveId || "all"]],
    },
  )

  const students: UniversityStudentReview[] = useMemo(() => {
    if (!query.data?.students) return []
    return query.data.students.map((s) =>
      mapApiStudentToReview(s, effectiveId || "univ-cu"),
    )
  }, [query.data, effectiveId])

  const pendingCount = useMemo(() => {
    if (typeof query.data?.pendingCount === "number") {
      return query.data.pendingCount
    }
    return students.filter((s) => s.status === "pending").length
  }, [query.data?.pendingCount, students])

  const reviewStudent = useCallback(
    async (
      studentId: string,
      status: "approved" | "rejected",
      rejectionReason?: string,
    ): Promise<boolean> => {
      // Optimistic update
      query.setData((prev) => {
        if (!prev) return prev
        const updatedStudents = prev.students.map((s) =>
          s.id === studentId
            ? {
                ...s,
                status,
                rejectionReason: status === "rejected" ? rejectionReason : undefined,
              }
            : s,
        )
        const updatedPending = updatedStudents.filter((s) => s.status === "pending").length

        return {
          ...prev,
          pendingCount: updatedPending,
          students: updatedStudents,
        }
      })

      const result = await clearanceMutation.mutate({
        studentId,
        payload: { status, rejectionReason },
      })

      if (!result) {
        query.refetch()
        return false
      }
      return true
    },
    [query, clearanceMutation],
  )

  return {
    students,
    pendingCount,
    rawQueue: query.data,
    loading: query.loading,
    error: query.error,
    refetch: query.refetch,
    reviewStudent,
    isSubmitting: clearanceMutation.loading,
  }
}
