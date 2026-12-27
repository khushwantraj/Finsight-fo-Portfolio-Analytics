/**
 * Converts an array of objects into a 2D matrix (array of arrays).
 * 
 * @param objs An array of objects with consistent keys.
 * @param includeHeader If true, the first row of the matrix will be the object keys.
 * @returns A 2D array representing the data.
 */
export function objectsToMatrix(objs: Record<string, any>[], includeHeader: boolean = true): (string | number | boolean | null)[][] {
    if (!objs || objs.length === 0) {
        return [];
    }

    // Use the keys from the first object as the canonical header order.
    const headers = Object.keys(objs[0]);
    const matrix: (string | number | boolean | null)[][] = [];

    if (includeHeader) {
        matrix.push(headers);
    }

    for (const obj of objs) {
        const row = headers.map(header => {
            const value = obj[header];
            // Handle null/undefined gracefully for Sheets API
            return value === undefined ? null : value;
        });
        matrix.push(row);
    }

    return matrix;
}

/**
 * A simple pass-through validator to check if data is already a 2D array.
 * @param data The data to check.
 * @returns True if the data is an array of arrays.
 */
export function is2DArray(data: any): data is any[][] {
    return Array.isArray(data) && data.every(row => Array.isArray(row));
}
