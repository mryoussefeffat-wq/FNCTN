"""Business controller for Public Showcase."""

from Public.Repositories.Interfaces.publicRepositoryInterface import PublicRepositoryInterface
from Public.Schemas.publicSchemas import LandingShowcaseResponse, FeaturedTournamentSchema


def get_landing_showcase(repo: PublicRepositoryInterface) -> LandingShowcaseResponse:
    raw_tournaments = repo.get_featured_tournaments()
    tournaments = [FeaturedTournamentSchema(**item) for item in raw_tournaments]
    return LandingShowcaseResponse(featuredTournaments=tournaments)
