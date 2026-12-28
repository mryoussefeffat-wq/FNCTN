/**
 * Re-exports the unified AuthContext hook so all imports share a single auth engine.
 */
export { useAuth, AuthProvider } from "../context/AuthContext"
export type { AuthContextValue as UseAuthReturn, AuthStatus } from "../context/AuthContext"
