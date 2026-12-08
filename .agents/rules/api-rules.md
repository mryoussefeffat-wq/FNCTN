---
trigger: model_decision
description: "Apply these rules whenever designing APIs, writing backend endpoints, or determining frontend data fetching strategies."
---

# FNCTN API Design & Performance Rules
I have created Docs\Technical\frontend-data-models.md and Docs\Technical\api_design_perf.md which outlines our trigger types, refresh frequencies, and performance optimization rules.

When you design the API endpoints and write data-fetching specifications for our React components, please review this document and specify for each endpoint:

Trigger: When this API is called (Page Mount, User Action, Debounced Input, or Interval).

Frequency & Caching: How often it should re-fetch and how long the data can stay cached.

Optimization Strategy: What technique to use (e.g., pagination, debouncing, optimistic UI, or small payload trimming)."