/**
 * Public & Showcase API Service
 * Endpoint: /api/public/landing (Tier C - 10 min cache)
 */

import { apiClient } from "./apiClient"
import type { LandingShowcaseResponse } from "../types/api"

const MOCK_LANDING_SHOWCASE: LandingShowcaseResponse = {
  featuredTournaments: [
    {
      id: "e4b2d184-7c98-4c01-a1b7-d1a293849102",
      title: "Egyptian Collegiate Football Cup 2026",
      sport: "Football",
      statusCategory: "live",
      startDate: "2026-10-15T09:00:00Z",
      endDate: "2026-10-28T21:00:00Z",
      venue: "Cairo University Stadium",
      city: "Giza",
      coverImageUrl: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
      teamsCount: 16,
      sponsor: {
        name: "Red Bull Egypt",
        badge: "REDBULL",
        logoUrl: "https://cdn.fnctn.eg/sponsors/redbull.png",
      },
      fanServices: [
        { icon: "🍔", label: "Food Trucks" },
        { icon: "🎧", label: "Live DJ Sets" },
        { icon: "🎁", label: "Energy Giveaways" },
      ],
    },
    {
      id: "c1f7a049-9231-4821-b1e9-918237461920",
      title: "National Universities Padel Masters 2026",
      sport: "Padel",
      statusCategory: "upcoming",
      startDate: "2026-11-05T10:00:00Z",
      endDate: "2026-11-08T22:00:00Z",
      venue: "New Cairo Athletic Club",
      city: "New Cairo",
      coverImageUrl: "https://images.unsplash.com/photo-1554068865-24cecd4e34b8",
      teamsCount: 32,
      sponsor: {
        name: "Vodafone Egypt",
        badge: "VODAFONE",
        logoUrl: "https://cdn.fnctn.eg/sponsors/vodafone.png",
      },
      fanServices: [
        { icon: "🎾", label: "Padel Clinic Demos" },
        { icon: "🥤", label: "Hydration Lounges" },
      ],
    },
    {
      id: "a9e8b7c6-5d4e-3f2a-1b0c-9876543210fe",
      title: "All-Egypt Collegiate Basketball Classic 2025",
      sport: "Basketball",
      statusCategory: "past",
      startDate: "2025-12-10T14:00:00Z",
      endDate: "2025-12-22T20:00:00Z",
      venue: "AUC Sports Center Arena",
      city: "New Cairo",
      coverImageUrl: "https://images.unsplash.com/photo-1546519638-68e109498ffc",
      teamsCount: 12,
      sponsor: {
        name: "Nike Sports",
        badge: "NIKE",
        logoUrl: "https://cdn.fnctn.eg/sponsors/nike.png",
      },
      fanServices: [
        { icon: "🏀", label: "All-Star Dunk Contest" },
        { icon: "🏆", label: "Championship Trophy Area" },
      ],
    },
  ],
}

export async function fetchLandingShowcase(): Promise<LandingShowcaseResponse> {
  return apiClient.get<LandingShowcaseResponse>("/public/landing", {
    cacheTier: "TIER_C",
    cacheTags: ["public", "landing"],
    skipAuth: true,
    mockFallback: MOCK_LANDING_SHOWCASE,
  })
}
