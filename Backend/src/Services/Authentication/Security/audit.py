"""Audit logging helper writing security and PII-access events to `audit_logs`."""

import logging
from typing import Any, Dict, Optional

logger = logging.getLogger("fnctn.audit")


def write_audit_log(
    supabase_client: Any,
    event_type: str,
    description: str,
    actor_user_id: Optional[str],
    actor_email: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """Persist a structured security/compliance event to PostgreSQL `audit_logs`."""
    record: Dict[str, Any] = {
        "event_type": event_type,
        "description": description,
        "actor_email": actor_email or "system@fnctn.eg",
        "metadata": metadata or {},
    }
    if actor_user_id:
        record["actor_user_id"] = str(actor_user_id)
    if entity_type:
        record["entity_type"] = entity_type
    if entity_id:
        record["entity_id"] = str(entity_id)

    try:
        supabase_client.table("audit_logs").insert(record).execute()
    except Exception as exc:
        logger.warning("Failed to persist audit_log event=%s: %s", event_type, exc)
