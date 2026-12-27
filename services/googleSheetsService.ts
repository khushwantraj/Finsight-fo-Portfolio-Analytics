
const STORAGE_KEY = 'finsight-google-sheet-url';

const getWebhookUrl = (): string | null => {
    return localStorage.getItem(STORAGE_KEY);
};

export const syncToSheet = async (payload: object) => {
    const url = getWebhookUrl();
    if (!url) {
        console.log("Google Sheet URL not configured. Skipping sync.");
        return;
    }

    try {
        await fetch(url, {
            method: 'POST',
            mode: 'no-cors', // Apps Script web apps often require this mode from client-side JS
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload)
        });
    } catch (error) {
        console.error("Error syncing to Google Sheet:", error);
    }
};

export const testConnection = async (): Promise<{status: 'success' | 'error', message: string}> => {
    const url = getWebhookUrl();
    if (!url) {
        return { status: 'error', message: 'URL not set. Please save a URL first.' };
    }

    try {
        // We can't use 'no-cors' here as we need to read the response.
        // This requires the Apps Script to be deployed correctly and may sometimes fail due to CORS.
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ action: 'TEST_CONNECTION' }),
            redirect: 'follow'
        });
        
        // Check if the response is OK and seems to be a valid JSON
        if (response.ok) {
            const result = await response.json();
            if (result.status === 'success') {
                return { status: 'success', message: 'Connection successful!' };
            }
        }
        return { status: 'error', message: 'Connection failed. Check URL and script deployment.' };

    } catch (error) {
        console.error("Error testing connection:", error);
        return { status: 'error', message: 'Connection failed. Check browser console for CORS errors.' };
    }
};
