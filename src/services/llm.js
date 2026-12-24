/**
 * LLM Service for AI-powered Receipt Scanning
 * Supports OpenAI-compatible APIs and Google Gemini
 */

const MODEL_PRIORITIES = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gpt-4.1-mini',
  'gpt-4o-mini',
  'gpt-4o',
  'gemini-1.5-flash',
];

const sortModels = (models) => {
  return [...models].sort((a, b) => {
    const indexA = MODEL_PRIORITIES.findIndex((p) => a.includes(p));
    const indexB = MODEL_PRIORITIES.findIndex((p) => b.includes(p));
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b);
  });
};

const normalizeBaseUrl = (baseUrl) => (baseUrl || '').trim().replace(/\/+$/, '');

export const llmService = {
  /**
   * Verifies the API key and fetches available models
   * @param {string} provider - 'openai', 'gemini', or 'custom'
   * @param {string} apiKey - The API key
   * @param {string} baseUrl - Base URL for OpenAI/Custom provider
   * @returns {Promise<string[]>} - List of sorted model names
   */
  async verifyAndFetchModels(provider, apiKey, baseUrl) {
    if (!apiKey) throw new Error('API Key is required');

    let models = [];

    if (provider === 'gemini') {
      const url = 'https://generativelanguage.googleapis.com/v1beta/models';
      const response = await fetch(url, {
        headers: {
          'x-goog-api-key': apiKey,
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `Gemini API Error: ${response.statusText}`);
      }

      const data = await response.json();
      if (!data.models) throw new Error('No models found in response');

      models = data.models
        .filter((m) => m.supportedGenerationMethods && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => m.name.replace('models/', ''));
    } else {
      const cleanBase = normalizeBaseUrl(baseUrl);
      if (!cleanBase) throw new Error('Base URL is required');
      const url = `${cleanBase}/models`;
      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `API Error: ${response.statusText}`);
      }

      const data = await response.json();
      if (!data.data) throw new Error('Invalid response format (missing data array)');

      if (provider === 'custom') {
        models = data.data.map((m) => m.id).filter(Boolean);
      } else {
        models = data.data
          .filter((m) => {
            const id = (m.id || '').toLowerCase();
            return id.includes('gpt') || id.includes('vision') || id.includes('o1') || id.includes('o3') || id.includes('o4');
          })
          .map((m) => m.id);
      }
    }

    return sortModels(models);
  },

  /**
   * Scans a receipt image using the configured AI provider
   * @param {File|Blob|string} imageInput - Compressed receipt File/Blob or data URL
   * @param {Object} config - { provider, apiKey, baseUrl, model }
   * @param {Object} [context] - { categories?: string[], tags?: string[], dateFormat?: string }
   * @returns {Promise<Object>} - Parsed receipt data
   */
  async scanReceiptWithAI(imageInput, config, context = {}) {
    const { provider, apiKey, baseUrl, model } = config || {};
    if (!apiKey || !model) throw new Error('AI configuration missing (API key or model)');

    let base64Image;
    let mimeType = 'image/jpeg';

    if (typeof imageInput === 'string' && imageInput.startsWith('data:')) {
      base64Image = imageInput;
      const match = imageInput.match(/^data:([^;]+);base64,/);
      if (match) mimeType = match[1];
    } else {
      mimeType = imageInput.type || 'image/jpeg';
      base64Image = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(imageInput);
      });
    }

    const dateFormat = context.dateFormat || 'DD/MM/YYYY';
    const categories = Array.isArray(context.categories) ? context.categories.slice(0, 200) : [];
    const tags = Array.isArray(context.tags) ? context.tags.slice(0, 100) : [];

    const categoryGuidance =
      categories.length > 0
        ? `Pick "category_guess" EXACTLY from this list when one fits:\n${JSON.stringify(categories)}`
        : 'Provide a short generic "category_guess" derived from the merchant or item.';

    const tagGuidance =
      tags.length > 0
        ? `Pick relevant lowercase tags for "tags_guess" ONLY from this allowed list (may be empty []):\n${JSON.stringify(tags)}`
        : 'Suggest up to 3 relevant lowercase tags in "tags_guess" (e.g., ["coffee", "visa"]) or [].';

    const SYSTEM_PROMPT = `Analyze this image. It is either a receipt/invoice or a general object/item. Return ONLY a valid JSON object (no markdown, no backticks).

DATE LOGIC:
1. Search strictly for visible text resembling a date on a receipt/document within the image.
2. Use the user's preferred format (${dateFormat}) ONLY to resolve ambiguous dates (e.g. 01/02).
3. Always output "date" strictly in YYYY-MM-DD format.
4. If NO text date is visible (e.g., photo of a food item, coffee cup, or object), return null. DO NOT guess today's date.

JSON SCHEMA:
{
  "is_receipt": boolean,
  "transaction_type": "expense" | "income",
  "date": "YYYY-MM-DD" | null,
  "time": "HH:MM" | null,
  "merchant": string,
  "amount": number,
  "currency": string | null,
  "category_guess": string | null,
  "payment_method": string | null,
  "items_summary": string,
  "tags_guess": string[]
}

RULES:
- If RECEIPT: extract total amount as a positive number; set "transaction_type" to "income" only for refunds/credits/payouts, otherwise "expense"; set "payment_method" if visible (e.g., "Visa", "Cash", "Debit", "PayNow", "Apple Pay"); "items_summary" max 6 words.
- If OBJECT (no receipt text): guess "merchant" from brand/logo/type (e.g., "Starbucks", "Taxi"), describe visual item in "items_summary", set "amount": 0, "date": null, "time": null, "transaction_type": "expense", "is_receipt": false.
- ${categoryGuidance}
- ${tagGuidance}`;

    let responseText = '';

    if (provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const base64Data = base64Image.split(',')[1];

      const payload = {
        contents: [
          {
            parts: [
              { text: SYSTEM_PROMPT },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error?.message || `Gemini Error: ${response.status}`);
      }

      const data = await response.json();
      responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    } else {
      const cleanBase = normalizeBaseUrl(baseUrl);
      const url = `${cleanBase}/chat/completions`;

      const payload = {
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [{ type: 'image_url', image_url: { url: base64Image } }],
          },
        ],
        max_tokens: 500,
      };

      if (provider === 'openai') {
        payload.response_format = { type: 'json_object' };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error?.message || `API Error: ${response.status}`);
      }

      const data = await response.json();
      responseText = data.choices?.[0]?.message?.content;
    }

    if (!responseText) throw new Error('No response from AI provider');

    const cleanJson = responseText
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();

    try {
      return JSON.parse(cleanJson);
    } catch {
      console.error('Failed to parse AI response:', responseText);
      throw new Error('AI returned invalid JSON');
    }
  },
};
