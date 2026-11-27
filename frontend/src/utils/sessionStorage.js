const STORAGE_KEY = "smartYogaAI_sessions";

/*
 * Get all saved practice sessions
 */
export function getPracticeSessions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return [];
    }

    const sessions = JSON.parse(saved);

    return Array.isArray(sessions) ? sessions : [];
  } catch (error) {
    console.error("Unable to read practice sessions:", error);
    return [];
  }
}


/*
 * Save a completed practice session
 */
export function savePracticeSession(session) {
  try {
    const sessions = getPracticeSessions();

    const newSession = {
      id: `session-${Date.now()}`,
      ...session,
      createdAt: new Date().toISOString(),
    };

    const updatedSessions = [
      newSession,
      ...sessions,
    ];

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(updatedSessions)
    );

    return newSession;
  } catch (error) {
    console.error("Unable to save practice session:", error);
    return null;
  }
}


/*
 * Clear all practice history
 */
export function clearPracticeSessions() {
  localStorage.removeItem(STORAGE_KEY);
}