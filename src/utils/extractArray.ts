/**
 * Extracts array-like data from text strings
 * @param text - The text to extract arrays from
 * @returns Array of extracted items
 */
export const extractArrayFromText = (text: string): string[] => {
  if (!text) return [];
  
  // Try to parse as JSON array first
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return parsed.filter(item => typeof item === 'string');
    }
  } catch (error) {
    // Continue with other extraction methods
  }
  
  // Extract items separated by common delimiters
  const delimiters = [',', ';', '\n', '|', '•', '-'];
  
  for (const delimiter of delimiters) {
    if (text.includes(delimiter)) {
      return text
        .split(delimiter)
        .map(item => item.trim())
        .filter(item => item.length > 0);
    }
  }
  
  // If no delimiters found, return the text as a single item array
  return [text.trim()];
};

/**
 * Extracts key-value pairs from text
 * @param text - The text to extract pairs from
 * @returns Object with extracted key-value pairs
 */
export const extractKeyValuePairs = (text: string): Record<string, string> => {
  const result: Record<string, string> = {};
  
  if (!text) return result;
  
  // Try to parse as JSON object first
  try {
    const parsed = JSON.parse(text);
    if (typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (error) {
    // Continue with other extraction methods
  }
  
  // Extract key-value pairs using common patterns
  const lines = text.split('\n');
  
  for (const line of lines) {
    const colonMatch = line.match(/^([^:]+):\s*(.+)$/);
    if (colonMatch) {
      result[colonMatch[1].trim()] = colonMatch[2].trim();
      continue;
    }
    
    const equalMatch = line.match(/^([^=]+)=\s*(.+)$/);
    if (equalMatch) {
      result[equalMatch[1].trim()] = equalMatch[2].trim();
      continue;
    }
  }
  
  return result;
};

export default {
  extractArrayFromText,
  extractKeyValuePairs,
}; 