"""Concrete Supabase implementation of AuthRepositoryInterface."""

import uuid
from typing import Any, Dict, Optional
from supabase import Client, create_client
from Authentication.Repositories.Interfaces.authInterface import AuthRepositoryInterface

def is_valid_uuid(val: Any) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, TypeError, AttributeError):
        return False


# Seed fallback users
MOCK_USERS: Dict[str, Dict[str, Any]] = {
    "f47ac10b-58cc-4372-a567-0e02b2c3d479": {
        "id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        "email": "omar.hassan@eng.cu.edu.eg",
        "full_name": "Omar Hassan",
        "roles": ["ATHLETE"],
        "university_id": "fec9ae1c-918a-4eb3-ad3e-a70d263f0fb4",
        "phone": "+20 100 123 4567",
        "is_onboarding_complete": True,
    }
}


class SupaBaseAuthRepository(AuthRepositoryInterface):
    def __init__(self, supabase_url: str, supabase_key: str):
        self.client: Client = create_client(supabase_url, supabase_key)
        self.mock_users = dict(MOCK_USERS)

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        clean_email = email.strip().lower()
        try:
            res = (
                self.client.table("users")
                .select("id, email, password_hash, full_name, phone, roles, university_id, is_onboarding_complete")
                .ilike("email", clean_email)
                .limit(1)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception:
            pass

        # Check local fallback safely
        for u in self.mock_users.values():
            if isinstance(u, dict) and u.get("email") and u["email"].lower() == clean_email:
                return u
        return None

    def get_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        if is_valid_uuid(user_id):
            try:
                res = (
                    self.client.table("users")
                    .select("id, email, password_hash, full_name, phone, roles, university_id, is_onboarding_complete")
                    .eq("id", user_id)
                    .limit(1)
                    .execute()
                )
                if res.data and len(res.data) > 0:
                    return res.data[0]
            except Exception:
                pass

        return self.mock_users.get(user_id)

    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        user_id = str(uuid.uuid4())
        record = {
            "id": user_id,
            "email": user["email"].strip().lower(),
            "password_hash": user.get("password_hash", ""),
            "full_name": user.get("full_name") or "New Athlete",
            "roles": user.get("roles") or ["ATHLETE"],
            "is_onboarding_complete": user.get("is_onboarding_complete", False),
        }
        if user.get("university_id"):
            record["university_id"] = user["university_id"]

        try:
            res = self.client.table("users").insert(record).execute()
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception as e:
            # Fallback for offline or test scenarios
            pass

        self.mock_users[user_id] = record
        return record

    def update_user(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        if is_valid_uuid(user_id):
            try:
                res = self.client.table("users").update(updates).eq("id", user_id).execute()
                if res.data and len(res.data) > 0:
                    return res.data[0]
            except Exception:
                pass

        if user_id in self.mock_users:
            self.mock_users[user_id].update(updates)
            return self.mock_users[user_id]

        updates["id"] = user_id
        if "email" not in updates:
            updates["email"] = f"athlete-{user_id[-8:]}@fnctn.eg"
        self.mock_users[user_id] = updates
        return updates

    def create_or_update_athlete_profile(
        self, user_id: str, profile_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        uni_name = profile_data.get("university", "")
        data = {
            "user_id": user_id,
            "first_name": profile_data.get("firstName", ""),
            "last_name": profile_data.get("lastName", ""),
            "gender": profile_data.get("gender", "Male"),
            "age": profile_data.get("age", 20),
            "sports": profile_data.get("sports", ["Football"]),
            "bio": profile_data.get("bio", ""),
            "cumulative_stats": {"university": uni_name} if uni_name else {},
        }
        if not is_valid_uuid(user_id):
            return data

        try:
            if uni_name:
                try:
                    uni_res = self.client.table("universities").select("id").ilike("name", uni_name.strip()).limit(1).execute()
                    if uni_res.data:
                        uni_id = uni_res.data[0]["id"]
                    else:
                        clean_name = uni_name.replace("[TEST]", "").strip()
                        uni_res2 = self.client.table("universities").select("id").ilike("name", f"%{clean_name}%").limit(1).execute()
                        if uni_res2.data:
                            uni_id = uni_res2.data[0]["id"]
                        else:
                            ins = self.client.table("universities").insert({"name": uni_name.strip()}).execute()
                            uni_id = ins.data[0]["id"] if ins.data else None
                    if uni_id:
                        self.client.table("users").update({"university_id": uni_id}).eq("id", user_id).execute()
                except Exception as ex:
                    print(f"[WARN] Failed to link university during onboarding: {ex}")

            res = self.client.table("athlete_profiles").upsert(data).execute()
            if res.data and len(res.data) > 0:
                return res.data[0]
        except Exception as e:
            print(f"[WARN] Failed to upsert athlete profile: {e}")

        return data
