"""Populate Supabase database with distinct [TEST] records."""

import os
from dotenv import load_dotenv
from supabase import create_client

load_dotenv("Backend/.env")
url = os.getenv("SUPABASE_URL")
key = os.getenv("SUPABASE_KEY")
client = create_client(url, key)

print("Connected to Supabase:", url)

# 1. Update/Insert Universities
print("\n--- 1. UNIVERSITIES ---")
uni_id = "00000000-0000-0000-0000-000000000001"
client.table("universities").upsert({
    "id": uni_id,
    "name": "[TEST] Cairo University",
    "city": "[TEST] Giza",
}).execute()
print("Upserted [TEST] Cairo University")

uni_auc_id = "00000000-0000-0000-0000-000000000002"
client.table("universities").upsert({
    "id": uni_auc_id,
    "name": "[TEST] American University in Cairo",
    "city": "[TEST] New Cairo",
}).execute()
print("Upserted [TEST] American University in Cairo")

# 2. Update/Insert Users
print("\n--- 2. USERS ---")
user_id = "f47ac10b-58cc-4372-a567-0e02b2c3d479"
client.table("users").upsert({
    "id": user_id,
    "email": "omar.hassan@test.cu.edu.eg",
    "password_hash": "dummyhash",
    "full_name": "[TEST] Omar Hassan",
    "phone": "+20 100 999 8888",
    "university_id": uni_id,
    "verification_status": "APPROVED",
    "is_onboarding_complete": True,
}).execute()
print(f"Upserted user: [TEST] Omar Hassan ({user_id})")

# 3. Update/Insert Athlete Profiles
print("\n--- 3. ATHLETE PROFILES ---")
client.table("athlete_profiles").upsert({
    "user_id": user_id,
    "first_name": "[TEST] Omar",
    "last_name": "[TEST] Hassan",
    "gender": "Male",
    "bio": "[TEST] Live database bio - Verified collegiate striker testing database connection.",
    "avatar_url": "https://images.unsplash.com/photo-1534528741775-53994a69daeb",
    "age": 21,
    "height_cm": 188,
    "weight_kg": 82,
    "jersey_number": 99,
    "dominant_foot": "RIGHT",
    "primary_position": "[TEST] Striker (ST)",
    "sports": ["Football"],
}).execute()
print("Upserted athlete_profile for [TEST] Omar Hassan")

# 4. Update/Insert Tournaments (Live, Upcoming, Past)
print("\n--- 4. TOURNAMENTS ---")
tournaments_data = [
    {
        "id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "title": "[TEST] Live Egyptian Football Cup 2026",
        "sport": "Football",
        "city": "[TEST] Giza",
        "cover_image_url": "https://images.unsplash.com/photo-1508098682722-e99c43a406b2",
        "category": "MEN",
        "status": "LIVE",
        "start_date": "2026-10-15T09:00:00Z",
        "end_date": "2026-10-28T21:00:00Z",
        "venue_details": {"name": "[TEST] Cairo University Stadium"},
        "max_teams": 16,
        "min_team_size": 1,
        "entry_fee_egp": 1500,
    },
    {
        "id": "c1f7a049-9231-4821-b1e9-918237461920",
        "title": "[TEST] Upcoming Universities Padel Masters 2026",
        "sport": "Padel",
        "city": "[TEST] New Cairo",
        "cover_image_url": "https://images.unsplash.com/photo-1554068865-24cecd4e34b8",
        "category": "MIXED",
        "status": "UPCOMING",
        "start_date": "2026-11-05T10:00:00Z",
        "end_date": "2026-11-08T22:00:00Z",
        "venue_details": {"name": "[TEST] New Cairo Athletic Club"},
        "max_teams": 32,
        "min_team_size": 1,
        "entry_fee_egp": 1000,
    },
    {
        "id": "a9e8b7c6-5d4e-3f2a-1b0c-9876543210fe",
        "title": "[TEST] Past All-Egypt Basketball Classic 2025",
        "sport": "Basketball",
        "city": "[TEST] Alexandria",
        "cover_image_url": "https://images.unsplash.com/photo-1546519638-68e109498ffc",
        "category": "MEN",
        "status": "PAST",
        "start_date": "2025-12-10T14:00:00Z",
        "end_date": "2025-12-22T20:00:00Z",
        "venue_details": {"name": "[TEST] AUC Sports Arena"},
        "max_teams": 12,
        "min_team_size": 1,
        "entry_fee_egp": 0,
    },
]

for t in tournaments_data:
    client.table("tournaments").upsert(t).execute()
    print(f"Upserted tournament: {t['title']}")

# 5. Tournament Sponsors
print("\n--- 5. SPONSORS ---")
sponsors_data = [
    {
        "tournament_id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
        "name": "[TEST] Red Bull Egypt",
        "badge": "TEST-RB",
        "tier": "Title Sponsor",
    },
    {
        "tournament_id": "c1f7a049-9231-4821-b1e9-918237461920",
        "name": "[TEST] Vodafone Egypt",
        "badge": "TEST-VF",
        "tier": "Telecom Partner",
    },
    {
        "tournament_id": "a9e8b7c6-5d4e-3f2a-1b0c-9876543210fe",
        "name": "[TEST] Nike Sports",
        "badge": "TEST-NK",
        "tier": "Gear Partner",
    },
]

for s in sponsors_data:
    client.table("tournament_sponsors").delete().eq("tournament_id", s["tournament_id"]).execute()
    client.table("tournament_sponsors").insert(s).execute()
    print(f"Inserted sponsor: {s['name']}")

# 6. Fan Services
print("\n--- 6. FAN SERVICES ---")
fan_services_data = [
    {"tournament_id": "e4b2d184-7c98-4c01-a1b7-d1a293849102", "icon": "🍔", "label": "[TEST] Food Trucks", "enabled": True},
    {"tournament_id": "e4b2d184-7c98-4c01-a1b7-d1a293849102", "icon": "🎧", "label": "[TEST] Live DJ", "enabled": True},
    {"tournament_id": "c1f7a049-9231-4821-b1e9-918237461920", "icon": "🎾", "label": "[TEST] Padel Clinics", "enabled": True},
    {"tournament_id": "a9e8b7c6-5d4e-3f2a-1b0c-9876543210fe", "icon": "🏆", "label": "[TEST] Trophy Display", "enabled": True},
]

for fs in fan_services_data:
    client.table("tournament_fan_services").delete().eq("tournament_id", fs["tournament_id"]).execute()

for fs in fan_services_data:
    client.table("tournament_fan_services").insert(fs).execute()
    print(f"Inserted fan service: {fs['label']}")

# 7. Venues & Pitches
print("\n--- 7. VENUES & PITCHES ---")
venue_id = "00000000-0000-0000-0000-000000000050"
client.table("venues").upsert({
    "id": venue_id,
    "name": "[TEST] Cairo University Stadium",
    "location": "[TEST] Giza Main Campus, Cairo",
}).execute()
print("Upserted venue: [TEST] Cairo University Stadium")

pitch_id = "00000000-0000-0000-0000-000000000051"
client.table("pitches").upsert({
    "id": pitch_id,
    "venue_id": venue_id,
    "name": "[TEST] Pitch 1",
    "surface_type": "Natural Grass",
}).execute()
print("Upserted pitch: [TEST] Pitch 1")

# 8. Teams & Team Members
print("\n--- 8. TEAMS ---")
team_id = "00000000-0000-0000-0000-000000000010"
client.table("teams").upsert({
    "id": team_id,
    "name": "[TEST] Cairo Wolves FC",
    "sport": "Football",
    "color": "#A60E13",
    "university_id": uni_id,
    "owner_id": user_id,
    "category": "MEN",
    "invite_code": "TST782",
}).execute()
print("Upserted team: [TEST] Cairo Wolves FC")

opponent_team_id = "00000000-0000-0000-0000-000000000020"
client.table("teams").upsert({
    "id": opponent_team_id,
    "name": "[TEST] AUC Titans",
    "sport": "Football",
    "color": "#00205B",
    "university_id": uni_auc_id,
    "owner_id": user_id,
    "category": "MEN",
    "invite_code": "AUCTST",
}).execute()
print("Upserted opponent team: [TEST] AUC Titans")

client.table("team_members").delete().eq("team_id", team_id).execute()
client.table("team_members").insert({
    "team_id": team_id,
    "user_id": user_id,
    "role": "CAPTAIN",
    "status": "ACTIVE",
}).execute()
print("Added team member: [TEST] Omar Hassan as CAPTAIN")

# 9. Matches
print("\n--- 9. MATCHES ---")
match_id = "00000000-0000-0000-0000-000000000060"
client.table("matches").upsert({
    "id": match_id,
    "tournament_id": "e4b2d184-7c98-4c01-a1b7-d1a293849102",
    "pitch_id": pitch_id,
    "stage": "[TEST] Semi-Final",
    "status": "SCHEDULED",
    "team_a_id": team_id,
    "team_b_id": opponent_team_id,
    "scheduled_time": "2026-10-27T16:00:00Z",
}).execute()
print("Upserted match: [TEST] Semi-Final (Cairo Wolves FC vs AUC Titans)")

print("\n=== POPULATION COMPLETED SUCCESSFULLY! ===")
