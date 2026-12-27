import type { Page } from '../types';

/**
 * Sends a logging event to the backend API.
 * This is a fire-and-forget operation from the frontend's perspective.
 * @param page The page where the event occurred.
 * @param action A descriptor for the event (e.g., 'add_expense').
 * @param data A flat object containing the data to log.
 */
export const logEvent = async (page: Page, action: string, data: Record<string, any> = {}) => {
  const payload = {
    page,
    action,
    ...data,
  };

  try {
    // We don't need to await the response or handle the result on the client.
    fetch('/api/sheets/log', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    // Log to console for debugging, but don't interrupt the user.
    console.error('Finsight logging service failed:', error);
  }
};
