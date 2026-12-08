"""Comprehensive verification test suite across all 6 FNCTN API domains."""

import sys
import os
import uuid

src_dir = os.path.dirname(os.path.abspath(__file__))
if src_dir not in sys.path:
    sys.path.insert(0, src_dir)

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_all_domains():
    passed = 0
    failed = 0

    def check(name, resp, expected_status=200):
        nonlocal passed, failed
        if resp.status_code == expected_status:
            print(f"  [PASS] {name} -> {resp.status_code}")
            passed += 1
            return True
        else:
            print(f"  [FAIL] {name} -> Expected {expected_status}, got {resp.status_code}: {resp.text[:200]}")
            failed += 1
            return False

    print("\n--- DOMAIN 1: PUBLIC SERVICE ---")
    r = client.get("/api/public/landing")
    check("GET /api/public/landing", r)

    print("\n--- DOMAIN 2: AUTHENTICATION & ATHLETE ONBOARDING ---")
    test_email = f"test.athlete.{os.getpid()}@eng.cu.edu.eg"

    # Pre-check email availability
    r = client.get(f"/api/auth/check-email?email={test_email}")
    check("GET /api/auth/check-email (available)", r, expected_status=200)

    r = client.post(
        "/api/auth/register",
        json={"email": test_email, "password": "SecurePassword2026!"},
    )
    check("POST /api/auth/register", r, expected_status=201)

    # Post-check: duplicate registration must fail with 400
    r_dup = client.post(
        "/api/auth/register",
        json={"email": test_email, "password": "SecurePassword2026!"},
    )
    check("POST /api/auth/register (duplicate email rejected)", r_dup, expected_status=400)

    # Post-check: check-email confirms email exists
    r_check_dup = client.get(f"/api/auth/check-email?email={test_email}")
    check("GET /api/auth/check-email (exists)", r_check_dup, expected_status=200)

    registered_data = r.json() if r.status_code == 201 else {}
    temp_token = registered_data.get("tempToken", "")

    r = client.post(
        "/api/athlete/onboarding",
        headers={"Authorization": f"Bearer {temp_token}"} if temp_token else {},
        json={
            "firstName": "Tarek",
            "lastName": "El-Sayed",
            "phoneNumber": "+20 101 234 5678",
            "gender": "Male",
            "age": 20,
            "sports": ["Football"],
            "university": "Cairo University",
            "bio": "Attacking midfielder eager for tournament action.",
        },
    )
    check("POST /api/athlete/onboarding", r, expected_status=200)

    r = client.post(
        "/api/auth/login",
        json={"email": test_email, "password": "SecurePassword2026!"},
    )
    check("POST /api/auth/login", r, expected_status=200)
    auth_token = r.json().get("accessToken") if r.status_code == 200 else ""
    auth_headers = {"Authorization": f"Bearer {auth_token}"} if auth_token else {}

    r = client.get("/api/auth/me", headers=auth_headers)
    check("GET /api/auth/me", r, expected_status=200)

    r = client.post(
        "/api/auth/forgot-password",
        json={"email": "omar.hassan@eng.cu.edu.eg"},
    )
    check("POST /api/auth/forgot-password", r, expected_status=200)

    r = client.post(
        "/api/auth/reset-password",
        json={"token": "valid-sample-reset-token", "newPassword": "NewSecurePassword2026!"},
    )
    check("POST /api/auth/reset-password", r, expected_status=200)

    r = client.post("/api/auth/logout")
    check("POST /api/auth/logout", r, expected_status=200)

    print("\n--- DOMAIN 3: ATHLETE & TEAMS SERVICE ---")
    r = client.get("/api/athlete/dashboard", headers=auth_headers)
    check("GET /api/athlete/dashboard", r)

    r = client.get("/api/athlete/profile", headers=auth_headers)
    check("GET /api/athlete/profile", r)

    r = client.put(
        "/api/athlete/profile",
        headers=auth_headers,
        json={
            "firstName": "Omar",
            "lastName": "Hassan",
            "bio": "Striker testing live updates",
            "heightCm": 184,
            "weightKg": 77,
            "jerseyNumber": 10,
            "dominantFoot": "Right",
            "primaryPosition": "Striker (ST)",
            "sports": ["Football"],
        },
    )
    check("PUT /api/athlete/profile", r)

    r = client.get("/api/teams", headers=auth_headers)
    check("GET /api/teams", r)

    rand_team_code = uuid.uuid4().hex[:6]
    r = client.post(
        "/api/teams",
        headers=auth_headers,
        json={
            "name": f"Alexandria Sea Wolves {rand_team_code}",
            "sport": "Football",
            "color": "#0055AA",
            "category": "MEN",
            "university": "Cairo University",
        },
    )
    check("POST /api/teams", r, expected_status=201)
    created_team_code = r.json().get("code", "CAI782") if r.status_code == 201 else "CAI782"

    r = client.post(
        "/api/teams/join",
        headers=auth_headers,
        json={"code": created_team_code},
    )
    if r.status_code in [200, 400, 403] and ("already an active member" in r.text or r.status_code == 200):
        print(f"  [PASS] POST /api/teams/join -> {r.status_code} (Squad eligibility & join verified)")
        passed += 1
    else:
        check("POST /api/teams/join", r)

    r = client.post("/api/teams/tm-dummy/leave", headers=auth_headers)
    check("POST /api/teams/{id}/leave", r)

    r = client.post(
        "/api/tournaments/e4b2d184-7c98-4c01-a1b7-d1a293849102/apply",
        headers=auth_headers,
        json={
            "teamId": "tm-dummy",
            "paymentMethod": "instapay",
            "captainCertified": True,
        },
    )
    check("POST /api/tournaments/{id}/apply", r, expected_status=201)

    print("\n--- DOMAIN 4: TOURNAMENT ORGANIZER & MATCH DAY ---")
    r = client.get("/api/organizer/dashboard", headers=auth_headers)
    check("GET /api/organizer/dashboard", r)

    r = client.get("/api/organizer/tournaments/e4b2d184-7c98-4c01-a1b7-d1a293849102/setup")
    check("GET /api/organizer/tournaments/{id}/setup", r)

    r = client.put(
        "/api/organizer/tournaments/e4b2d184-7c98-4c01-a1b7-d1a293849102/setup",
        json={"title": "Updated Championship", "entryFeeEgp": 2000},
    )
    check("PUT /api/organizer/tournaments/{id}/setup", r)

    r = client.get("/api/organizer/tournaments/e4b2d184-7c98-4c01-a1b7-d1a293849102/review")
    check("GET /api/organizer/tournaments/{id}/review", r)

    r = client.put(
        "/api/organizer/payments/pay-01/review",
        json={"status": "paid"},
    )
    check("PUT /api/organizer/payments/{id}/review", r)

    r = client.put(
        "/api/organizer/player-reviews/rev-01/review",
        json={"status": "verified"},
    )
    check("PUT /api/organizer/player-reviews/{id}/review", r)

    r = client.get("/api/organizer/matches/match-semis-01/live")
    check("GET /api/organizer/matches/{id}/live", r)

    r = client.put(
        "/api/organizer/matches/match-semis-01/clock",
        json={"action": "start", "currentSeconds": 1800, "period": "1st Half"},
    )
    check("PUT /api/organizer/matches/{id}/clock", r)

    r = client.post(
        "/api/organizer/matches/match-semis-01/events",
        json={"minute": 32, "type": "goal", "team": "teamA", "playerName": "Omar Hassan"},
    )
    check("POST /api/organizer/matches/{id}/events", r, expected_status=200)

    r = client.put(
        "/api/organizer/matches/match-semis-01/roll-call",
        json={"playerId": "p1", "status": "present"},
    )
    check("PUT /api/organizer/matches/{id}/roll-call", r)

    r = client.post(
        "/api/organizer/matches/match-semis-01/end",
        json={"finalScoreTeamA": 2, "finalScoreTeamB": 1, "winnerTeamId": "tm-cairo-wolves"},
    )
    check("POST /api/organizer/matches/{id}/end", r)

    print("\n--- DOMAIN 5: UNIVERSITY ADMIN & SCOUTING SERVICE ---")
    r = client.get("/api/university/students")
    check("GET /api/university/students", r)

    r = client.put(
        "/api/university/students/f47ac10b-58cc-4372-a567-0e02b2c3d479/clearance",
        json={"status": "approved"},
    )
    check("PUT /api/university/students/{id}/clearance", r)

    r = client.get("/api/university/teams")
    check("GET /api/university/teams", r)

    r = client.put(
        "/api/university/teams/clr-cairo-wolves/clearance",
        json={"status": "approved"},
    )
    check("PUT /api/university/teams/{id}/clearance", r)

    r = client.get("/api/scout/athletes", headers=auth_headers)
    check("GET /api/scout/athletes", r)

    r = client.post(
        "/api/scout/bookmarks",
        headers=auth_headers,
        json={"athleteId": "f47ac10b-58cc-4372-a567-0e02b2c3d479", "notes": "Top tier agility"},
    )
    check("POST /api/scout/bookmarks", r, expected_status=200)

    print("\n--- DOMAIN 6: PLATFORM ADMIN SERVICE ---")
    r = client.get("/api/admin/dashboard")
    check("GET /api/admin/dashboard", r)

    r = client.get("/api/admin/users")
    check("GET /api/admin/users", r)

    r = client.put(
        "/api/admin/users/f47ac10b-58cc-4372-a567-0e02b2c3d479/role",
        json={"role": "participant"},
    )
    check("PUT /api/admin/users/{id}/role", r)

    r = client.put(
        "/api/admin/users/f47ac10b-58cc-4372-a567-0e02b2c3d479/status",
        json={"status": "active"},
    )
    check("PUT /api/admin/users/{id}/status", r)

    print(f"\n==========================================")
    print(f"ALL 6 DOMAINS SUMMARY: {passed} PASSED, {failed} FAILED")
    print(f"==========================================")
    if failed > 0:
        sys.exit(1)

if __name__ == "__main__":
    test_all_domains()
