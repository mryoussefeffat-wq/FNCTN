"""Abstract repository interface for Tournament Organizer Portal (Staff / Committee Pitch Tools)."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class OrganizerRepositoryInterface(ABC):
    # Staff RBAC
    @abstractmethod
    def is_authorized_staff(self, user_id: str) -> bool:
        """Check whether user_id holds an active ORGANIZER or ADMIN role."""
        pass

    # Dashboard & Tournaments Studio (Info CRUD)
    @abstractmethod
    def get_dashboard(self, organizer_id: str) -> Dict[str, Any]:
        """Fetch tournaments with enrolled, university, fee, and verification counts."""
        pass

    @abstractmethod
    def list_tournaments(self) -> List[Dict[str, Any]]:
        """Fetch lightweight tournament list for top selector dropdowns."""
        pass

    @abstractmethod
    def create_tournament(self, organizer_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Insert new tournament with full info, text fan services, and sponsors."""
        pass

    @abstractmethod
    def get_tournament_setup(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch full Tournament Info, rules summary, sponsors, and text fan services."""
        pass

    @abstractmethod
    def update_tournament_setup(
        self, tournament_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Update Tournament Info, rules summary, sponsors, and text fan services."""
        pass

    @abstractmethod
    def delete_tournament(self, tournament_id: str) -> bool:
        """Soft-delete a tournament and clear its public visibility and featured flags."""
        pass

    @abstractmethod
    def set_tournament_visibility(
        self, tournament_id: str, is_published: bool
    ) -> Dict[str, Any]:
        """Atomically publish or unpublish a tournament via rpc_set_tournament_visibility."""
        pass

    @abstractmethod
    def set_featured_tournament(
        self, tournament_id: Optional[str]
    ) -> Dict[str, Any]:
        """Atomically feature a published tournament (or clear when None) via rpc_set_featured_tournament."""
        pass

    # Tournaments Studio: Bracket Setup
    @abstractmethod
    def get_tournament_bracket(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch bracket size, enrolled teams, and Round 1 match placements."""
        pass

    @abstractmethod
    def save_tournament_bracket(
        self,
        tournament_id: str,
        bracket_size: int,
        bracket_matches: List[Dict[str, Any]],
        include_third_place: bool = False,
    ) -> Dict[str, Any]:
        """Persist knockout bracket size, Round 1 placements, and optional Third Place match."""
        pass

    # Tournaments Studio: Tournament Organization (Schedule)
    @abstractmethod
    def get_tournament_schedule(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch all knockout matches with date, start/end times, and venue."""
        pass

    @abstractmethod
    def save_tournament_schedule(
        self, tournament_id: str, schedules: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Batch-update match dates, start/finish times, and venues."""
        pass

    # Manage Teams & Same-University Rosters
    @abstractmethod
    def list_organizer_teams(
        self,
        university: Optional[str] = None,
        search: Optional[str] = None,
        sport: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """List university teams with filter/search."""
        pass

    @abstractmethod
    def create_organizer_team(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Create a new team scoped to a university."""
        pass

    @abstractmethod
    def delete_organizer_team(self, team_id: str) -> bool:
        """Soft-delete a team."""
        pass

    @abstractmethod
    def get_team_roster(self, team_id: str) -> Dict[str, Any]:
        """Fetch active roster players for a team."""
        pass

    @abstractmethod
    def list_university_players(
        self,
        university: str,
        search: Optional[str] = None,
        page: int = 1,
        limit: int = 30,
    ) -> Dict[str, Any]:
        """Fetch registered athletes strictly belonging to a given university."""
        pass

    @abstractmethod
    def add_team_players(self, team_id: str, player_ids: List[str]) -> Dict[str, Any]:
        """Add same-university players to a team's active roster."""
        pass

    @abstractmethod
    def remove_team_player(self, team_id: str, player_id: str) -> bool:
        """Remove a player from a team's active roster."""
        pass

    @abstractmethod
    def set_team_captain(self, team_id: str, player_id: str) -> bool:
        """Designate an active roster member as the single Team Captain."""
        pass

    # Manage Teams: Tournament Enrollments
    @abstractmethod
    def get_tournament_enrollments(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch teams currently enrolled in a tournament."""
        pass

    @abstractmethod
    def enroll_team_in_tournament(self, tournament_id: str, team_id: str) -> Dict[str, Any]:
        """Enroll a team into a tournament respecting max_teams capacity."""
        pass

    @abstractmethod
    def unenroll_team_from_tournament(self, tournament_id: str, team_id: str) -> bool:
        """Unenroll a team from a tournament and clear its bracket slots."""
        pass

    # Groups & Standings
    @abstractmethod
    def get_tournament_groups(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch groups, assigned approved teams, and auto-calculated standings."""
        pass

    @abstractmethod
    def create_tournament_group(
        self, tournament_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Create a tournament group and assign approved enrolled teams."""
        pass

    @abstractmethod
    def update_tournament_group(
        self, tournament_id: str, group_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Update group metadata and team membership, recalculating standings."""
        pass

    @abstractmethod
    def delete_tournament_group(self, tournament_id: str, group_id: str) -> bool:
        """Delete a tournament group (cascading its group matches and standings)."""
        pass

    # Fixtures Control & Matches CRUD
    @abstractmethod
    def list_tournament_matches(
        self,
        tournament_id: str,
        match_type: Optional[str] = None,
        group_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """List all group and/or knockout matches for a tournament."""
        pass

    @abstractmethod
    def create_tournament_match(
        self, tournament_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Create a group or knockout match using approved enrolled teams only."""
        pass

    @abstractmethod
    def delete_tournament_match(self, match_id: str) -> bool:
        """Delete a match and recalculate standings / clear downstream slots as needed."""
        pass

    @abstractmethod
    def get_tournament_fixtures(self, tournament_id: str) -> Dict[str, Any]:
        """Fetch full knockout bracket tree with scores, statuses, winners, and champion."""
        pass

    @abstractmethod
    def update_fixture_match(
        self, match_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Update match score, status, winner (auto-advancing knockout or recalculating standings)."""
        pass

    # Review Desk
    @abstractmethod
    def get_verification_desk(
        self, tournament_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Fetch fee payment receipts and athlete accreditation reviews."""
        pass

    @abstractmethod
    def review_payment(
        self,
        payment_id: str,
        status: str,
        rejection_reason: Optional[str],
        reviewer_id: Optional[str] = None,
    ) -> bool:
        """Approve or reject team entry fee payment."""
        pass

    @abstractmethod
    def review_player_card(
        self,
        review_id: str,
        status: str,
        rejection_reason: Optional[str],
        reviewer_id: Optional[str] = None,
    ) -> bool:
        """Approve or reject athlete accreditation."""
        pass

    # Legacy Match Day Operations (retained for backward compatibility)
    @abstractmethod
    def get_live_match(self, match_id: str) -> Dict[str, Any]:
        pass

    @abstractmethod
    def update_roll_call(self, match_id: str, player_id: str, status: str) -> bool:
        pass

    @abstractmethod
    def log_match_event(self, match_id: str, event_data: Dict[str, Any]) -> Dict[str, Any]:
        pass

    @abstractmethod
    def update_match_clock(self, match_id: str, clock_data: Dict[str, Any]) -> bool:
        pass

    @abstractmethod
    def end_match(self, match_id: str, winner_team_id: Optional[str]) -> bool:
        pass
