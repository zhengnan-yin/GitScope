export function getGeminiClientOptions(apiKey: string) {
  const baseUrl = process.env.GEMINI_BASE_URL?.trim();

  return {
    apiKey,
    httpOptions: {
      ...(baseUrl ? { baseUrl } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  };
}
