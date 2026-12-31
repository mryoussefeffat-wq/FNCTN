import { useState } from "react"
import type {
  CreateTournamentGroupApiPayload,
  OrganizerGroup,
  TournamentGroupsApiResponse,
  UpdateTournamentGroupApiPayload,
} from "../../../services/organizerService"

interface GroupsAndStandingsManagerProps {
  data: TournamentGroupsApiResponse | null
  loading: boolean
  isSaving: boolean
  error: string | null
  onCreateGroup: (payload: CreateTournamentGroupApiPayload) => Promise<void>
  onUpdateGroup: (groupId: string, payload: UpdateTournamentGroupApiPayload) => Promise<void>
  onDeleteGroup: (groupId: string) => Promise<void>
  onRefresh: () => Promise<void>
  onOpenManageTeams?: () => void
}

export default function GroupsAndStandingsManager({
  data,
  loading,
  isSaving,
  error,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onRefresh,
  onOpenManageTeams,
}: GroupsAndStandingsManagerProps) {
  const [newGroupName, setNewGroupName] = useState("")
  const [newGroupTeamIds, setNewGroupTeamIds] = useState<string[]>([])
  const [localError, setLocalError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [editTeamIds, setEditTeamIds] = useState<string[]>([])
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  function flashSuccess(msg: string) {
    setSuccessMsg(msg)
    setTimeout(() => setSuccessMsg(null), 3000)
  }

  function toggleTeam(list: string[], setList: (next: string[]) => void, teamId: string) {
    if (list.includes(teamId)) {
      setList(list.filter((id) => id !== teamId))
    } else {
      setList([...list, teamId])
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setLocalError(null)
    const clean = newGroupName.trim()
    if (!clean) {
      setLocalError("Enter a group name (e.g., Group A).")
      return
    }
    try {
      await onCreateGroup({
        name: clean,
        teamIds: newGroupTeamIds,
      })
      setNewGroupName("")
      setNewGroupTeamIds([])
      flashSuccess(`Created "${clean}"`)
    } catch {
      // Surfacing via parent error prop
    }
  }

  function startEdit(group: OrganizerGroup) {
    setEditingGroupId(group.id)
    setEditName(group.name)
    setEditTeamIds([...group.teamIds])
    setLocalError(null)
  }

  async function handleSaveEdit(groupId: string) {
    setLocalError(null)
    const clean = editName.trim()
    if (!clean) {
      setLocalError("Group name cannot be empty.")
      return
    }
    try {
      await onUpdateGroup(groupId, {
        name: clean,
        teamIds: editTeamIds,
      })
      setEditingGroupId(null)
      flashSuccess(`Updated "${clean}"`)
    } catch {
      // Surfacing via parent error prop
    }
  }

  async function handleConfirmDelete(groupId: string) {
    setLocalError(null)
    try {
      await onDeleteGroup(groupId)
      setConfirmDeleteId(null)
      if (editingGroupId === groupId) setEditingGroupId(null)
      flashSuccess("Group deleted")
    } catch {
      setConfirmDeleteId(null)
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-12 text-center font-mono text-xs text-[#8E8E93]">
        Loading groups &amp; standings...
      </div>
    )
  }

  const approvedTeams = data?.approvedTeams ?? []
  const groups = data?.groups ?? []
  const unassignedTeams = approvedTeams.filter((t) => !t.groupId)
  const displayError = localError || error

  return (
    <div className="space-y-6">
      {/* Header & Scoring Rules Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#1F1F24] bg-[#0A0A0A] p-4 sm:p-5">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#A60E13]">
            Group Stage &amp; Auto-Calculated Standings
          </span>
          <p className="mt-0.5 text-xs text-[#8E8E93]">
            Assign approved enrolled teams to groups. Standings update automatically whenever group match scores are completed or edited.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <span className="rounded-xl border border-[#1F1F24] bg-[#000000] px-3 py-1.5 font-mono text-[11px] text-white">
              Points: <strong className="text-emerald-400">W {data.pointsWin}</strong> ·{" "}
              <strong className="text-amber-300">D {data.pointsDraw}</strong> ·{" "}
              <strong className="text-[#8E8E93]">L {data.pointsLoss}</strong>
            </span>
          )}
          <button
            type="button"
            disabled={loading || isSaving}
            onClick={() => void onRefresh()}
            className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-white hover:text-white transition cursor-pointer disabled:opacity-50"
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {displayError && (
        <div className="rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-4 py-3 font-mono text-xs text-[#FF6B70]">
          ⚠️ {displayError}
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/40 px-4 py-3 font-mono text-xs text-emerald-300">
          ✓ {successMsg}
        </div>
      )}

      {/* Strict Enrolled-Teams-Only Empty State */}
      {approvedTeams.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-3">
          <span className="text-3xl block">👥</span>
          <h3 className="font-sans text-lg font-bold text-white">
            No Approved Teams Enrolled Yet
          </h3>
          <p className="text-xs text-[#8E8E93] max-w-md mx-auto">
            Groups and standings only accept teams that are enrolled and approved for this tournament. Enroll teams first in Manage Teams.
          </p>
          {onOpenManageTeams && (
            <button
              type="button"
              onClick={onOpenManageTeams}
              className="mt-2 rounded-xl bg-[#A60E13] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer"
            >
              Go to Manage Teams →
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Create Group Card */}
          <form
            onSubmit={handleCreate}
            className="rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] p-5 space-y-4 shadow-xl"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1F1F24] pb-3">
              <h3 className="font-sans font-bold text-base text-white">
                + Create Group
              </h3>
              <span className="font-mono text-[11px] text-[#8E8E93]">
                {unassignedTeams.length} of {approvedTeams.length} approved teams unassigned
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block font-mono text-[10px] uppercase text-[#8E8E93] mb-1">
                  Group Name *
                </label>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="e.g. Group A"
                  className="w-full rounded-xl border border-[#1F1F24] bg-[#000000] px-3.5 py-2.5 text-sm text-white placeholder-[#71717A] focus:border-[#A60E13] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-7 flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving || !newGroupName.trim()}
                  className="flex min-h-[42px] items-center gap-2 rounded-xl bg-[#A60E13] px-5 py-2 font-mono text-xs font-bold uppercase tracking-wider text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-40"
                >
                  <span>{isSaving ? "Saving..." : "Create Group"}</span>
                </button>
              </div>
            </div>

            {/* Approved Enrolled Teams Multi-Select */}
            <div className="space-y-2">
              <span className="block font-mono text-[10px] uppercase text-[#8E8E93]">
                Assign Approved Enrolled Teams (Optional — can add later):
              </span>
              <div className="flex flex-wrap gap-2">
                {approvedTeams.map((team) => {
                  const alreadyTaken = Boolean(team.groupId)
                  const selected = newGroupTeamIds.includes(team.id)
                  return (
                    <button
                      key={team.id}
                      type="button"
                      disabled={alreadyTaken}
                      onClick={() => toggleTeam(newGroupTeamIds, setNewGroupTeamIds, team.id)}
                      title={
                        alreadyTaken
                          ? `Already assigned to ${team.groupName}`
                          : "Toggle team in new group"
                      }
                      className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs transition ${
                        alreadyTaken
                          ? "border-[#1F1F24] bg-[#050507] text-[#52525B] cursor-not-allowed opacity-60"
                          : selected
                            ? "border-[#A60E13] bg-[#A60E13]/20 text-white font-bold cursor-pointer"
                            : "border-[#1F1F24] bg-[#000000] text-[#A1A1AA] hover:border-white/40 hover:text-white cursor-pointer"
                      }`}
                    >
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded font-mono text-[9px] font-black text-white"
                        style={{ backgroundColor: team.color || "#A60E13" }}
                      >
                        {team.code}
                      </span>
                      <span>{team.name}</span>
                      {alreadyTaken && (
                        <span className="text-[10px] text-[#71717A]">({team.groupName})</span>
                      )}
                      {selected && <span className="text-[#A60E13]">✓</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          </form>

          {/* Existing Groups & Live Auto-Calculated Standings */}
          {groups.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#1F1F24] bg-[#0A0A0A] p-10 text-center space-y-2">
              <p className="font-sans text-sm font-bold text-white">No Groups Created Yet</p>
              <p className="font-mono text-xs text-[#8E8E93]">
                Create your first group above (or skip groups if this tournament is Knockout-only).
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map((group) => {
                const isEditing = editingGroupId === group.id
                const isConfirmingDelete = confirmDeleteId === group.id
                return (
                  <div
                    key={group.id}
                    className="overflow-hidden rounded-3xl border border-[#1F1F24] bg-[#0A0A0A] shadow-xl"
                  >
                    {/* Group Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F1F24] px-5 py-4">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="rounded-xl border border-[#A60E13] bg-[#000000] px-3 py-1.5 text-sm font-bold text-white focus:outline-none"
                        />
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <h4 className="font-sans text-lg font-bold text-white">
                            {group.name}
                          </h4>
                          <span className="rounded-md border border-[#1F1F24] bg-[#000000] px-2 py-0.5 font-mono text-[10px] text-[#8E8E93]">
                            {group.teamIds.length}{" "}
                            {group.teamIds.length === 1 ? "Team" : "Teams"}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleSaveEdit(group.id)}
                              className="rounded-xl bg-[#A60E13] px-3.5 py-1.5 font-mono text-xs font-bold text-white hover:bg-[#BF1218] transition cursor-pointer disabled:opacity-50"
                            >
                              {isSaving ? "Saving..." : "Save Group"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingGroupId(null)}
                              className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(group)}
                              className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3 py-1.5 font-mono text-xs text-white hover:border-[#A60E13] hover:text-[#A60E13] transition cursor-pointer"
                            >
                              Edit Teams
                            </button>
                            {isConfirmingDelete ? (
                              <div className="flex items-center gap-1.5 rounded-xl border border-[#A60E13]/60 bg-[#A60E13]/15 px-2.5 py-1">
                                <span className="font-mono text-[10px] text-[#FF8A8E]">
                                  Deletes group &amp; its matches!
                                </span>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => void handleConfirmDelete(group.id)}
                                  className="rounded-lg bg-[#A60E13] px-2 py-0.5 font-mono text-[10px] font-bold text-white cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-lg border border-[#1F1F24] px-2 py-0.5 font-mono text-[10px] text-[#8E8E93] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(group.id)}
                                className="rounded-xl border border-[#1F1F24] bg-[#141418] px-3 py-1.5 font-mono text-xs text-[#8E8E93] hover:border-[#A60E13] hover:text-[#FF6B70] transition cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Inline Team Editor */}
                    {isEditing && (
                      <div className="border-b border-[#1F1F24] bg-[#050507] px-5 py-4 space-y-2.5">
                        <p className="font-mono text-[10px] uppercase text-[#8E8E93]">
                          Select Approved Teams for {editName || group.name} (teams with completed matches in this group cannot be removed):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {approvedTeams.map((team) => {
                            const inOtherGroup = Boolean(
                              team.groupId && team.groupId !== group.id,
                            )
                            const selected = editTeamIds.includes(team.id)
                            return (
                              <button
                                key={team.id}
                                type="button"
                                disabled={inOtherGroup}
                                onClick={() => toggleTeam(editTeamIds, setEditTeamIds, team.id)}
                                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs transition ${
                                  inOtherGroup
                                    ? "border-[#1F1F24] bg-[#0A0A0A] text-[#52525B] cursor-not-allowed opacity-60"
                                    : selected
                                      ? "border-[#A60E13] bg-[#A60E13]/20 text-white font-bold cursor-pointer"
                                      : "border-[#1F1F24] bg-[#000000] text-[#A1A1AA] hover:border-white/40 hover:text-white cursor-pointer"
                                }`}
                              >
                                <span
                                  className="flex h-5 w-5 items-center justify-center rounded font-mono text-[9px] font-black text-white"
                                  style={{ backgroundColor: team.color || "#A60E13" }}
                                >
                                  {team.code}
                                </span>
                                <span>{team.name}</span>
                                {inOtherGroup && (
                                  <span className="text-[10px] text-[#71717A]">
                                    ({team.groupName})
                                  </span>
                                )}
                                {selected && <span className="text-[#A60E13]">✓</span>}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Auto-Calculated Standings Table */}
                    {group.standings.length === 0 ? (
                      <div className="p-6 text-center font-mono text-xs text-[#8E8E93]">
                        No teams assigned to this group yet. Click &quot;Edit Teams&quot; to assign approved teams.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[540px]">
                          <thead>
                            <tr className="border-b border-[#1F1F24] bg-[#050507] font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                              <th className="py-2.5 pl-5 pr-2 w-10">#</th>
                              <th className="py-2.5 px-2">Team</th>
                              <th className="py-2.5 px-2 text-center">P</th>
                              <th className="py-2.5 px-2 text-center">W</th>
                              <th className="py-2.5 px-2 text-center">D</th>
                              <th className="py-2.5 px-2 text-center">L</th>
                              <th className="py-2.5 px-2 text-center">PF/GF</th>
                              <th className="py-2.5 px-2 text-center">PA/GA</th>
                              <th className="py-2.5 px-2 text-center">Diff</th>
                              <th className="py-2.5 pl-2 pr-5 text-right text-white">Pts</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1F1F24]/70 text-xs">
                            {group.standings.map((row) => (
                              <tr key={row.teamId} className="hover:bg-[#111115]">
                                <td className="py-2.5 pl-5 pr-2 font-mono font-bold text-[#8E8E93]">
                                  {row.rank}
                                </td>
                                <td className="py-2.5 px-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[9px] font-black text-white"
                                      style={{ backgroundColor: row.color || "#A60E13" }}
                                    >
                                      {row.code}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-white truncate">
                                        {row.teamName}
                                      </p>
                                      <p className="font-mono text-[10px] text-[#8E8E93] truncate">
                                        {row.university}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-white">
                                  {row.played}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-emerald-400">
                                  {row.won}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-[#A1A1AA]">
                                  {row.drawn}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-[#FF6B70]">
                                  {row.lost}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-[#A1A1AA]">
                                  {row.scored}
                                </td>
                                <td className="py-2.5 px-2 text-center font-mono text-[#A1A1AA]">
                                  {row.conceded}
                                </td>
                                <td
                                  className={`py-2.5 px-2 text-center font-mono font-semibold ${
                                    row.diff > 0
                                      ? "text-emerald-400"
                                      : row.diff < 0
                                        ? "text-[#FF6B70]"
                                        : "text-[#8E8E93]"
                                  }`}
                                >
                                  {row.diff > 0 ? `+${row.diff}` : row.diff}
                                </td>
                                <td className="py-2.5 pl-2 pr-5 text-right font-mono text-sm font-black text-white">
                                  {row.points}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
