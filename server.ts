import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildRagContextForPrompt,
  recommendGrievancePortal,
  retrieveRelevantSchemes,
} from './src/lib/ragEngine.ts';
import type { CitizenProfile, LanguageCode } from './src/types/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_LANGUAGES: Record<LanguageCode, string> = {
  en: 'English (clear, simple Indian English)',
  hi: 'Hindi (हिन्दी — clear, everyday conversational Hindi in Devanagari script)',
  te: 'Telugu (తెలుగు — clear, respectful conversational Telugu script)',
  ta: 'Tamil (தமிழ் — clear, respectful conversational Tamil script)',
  bn: 'Bengali (বাংলা — clear, respectful conversational Bengali script)',
  mr: 'Marathi (मराठी — clear, respectful conversational Marathi in Devanagari script)',
};

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
]);

function getGeminiClient(apiVersion: 'v1beta' | 'v1' = 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add a valid key in Settings > Secrets.'
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 503;
    err.code = 'MISSING_API_KEY';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getWisprFlowConfig(): { apiKey: string; apiUrl: string } | null {
  const apiKey = process.env.WISPRFLOW_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_WISPRFLOW_API_KEY') {
    return null;
  }
  const rawUrl =
    process.env.WISPRFLOW_API_URL?.trim() ||
    'https://platform-api.wisprflow.ai/api/v1/dash/api';
  const apiUrl = rawUrl.startsWith('https://')
    ? rawUrl
    : 'https://platform-api.wisprflow.ai/api/v1/dash/api';
  return { apiKey, apiUrl };
}

function normalizeLanguage(lang: unknown): LanguageCode {
  if (typeof lang === 'string' && lang in ALLOWED_LANGUAGES) {
    return lang as LanguageCode;
  }
  return 'en';
}

async function callWithTransientRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const errObj = err as { status?: number; statusCode?: number; message?: string };
    const status = errObj?.status || errObj?.statusCode || 0;
    const msg = String(errObj?.message || '').toLowerCase();
    const isTransient =
      status === 500 ||
      status === 503 ||
      status === 504 ||
      msg.includes('unavailable') ||
      msg.includes('internal') ||
      msg.includes('econnreset');
    if (!isTransient) throw err;
    await new Promise((resolve) => setTimeout(resolve, 650));
    return await fn();
  }
}

function handleGeminiError(
  error: unknown,
  res: express.Response,
  usedPaidModel: boolean
) {
  const errObj = error as {
    status?: number;
    statusCode?: number;
    message?: string;
    code?: string;
  };
  const status = errObj?.status || errObj?.statusCode || 500;
  const rawMessage = errObj?.message || 'Unable to reach AI service.';
  const lower = rawMessage.toLowerCase();

  if (errObj?.code === 'MISSING_API_KEY') {
    return res.status(503).json({
      error: rawMessage,
      code: 'MISSING_API_KEY',
    });
  }

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    (usedPaidModel && (status === 403 || lower.includes('permission_denied')))
  ) {
    return res.status(429).json({
      error: usedPaidModel
        ? 'Deep Reasoning Mode uses gemini-4-carbon, which requires a billing-enabled API key in Settings > Secrets. You can switch to Standard Mode (gemini-4-hydrogen) to continue right away.'
        : 'API quota limit reached. Please check your Gemini API key quota in Settings > Secrets and try again.',
      code: usedPaidModel ? 'PAID_MODEL_REQUIRED' : 'QUOTA_EXHAUSTED',
      paidKeyRequired: usedPaidModel,
    });
  }

  if (status === 403 || status === 401 || lower.includes('api_key_invalid')) {
    return res.status(403).json({
      error:
        'Your Gemini API key could not be verified. Please check your key in Settings > Secrets.',
      code: 'API_KEY_INVALID',
    });
  }

  console.error('[VoiceSahayak API Error]', status, rawMessage);
  return res.status(502).json({
    error: 'The AI service encountered an issue while processing your request. Please try again.',
    code: 'UPSTREAM_ERROR',
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'VoiceSahayak',
      wisprFlowConfigured: Boolean(getWisprFlowConfig()),
    });
  });

  // 1. Multilingual RAG Voice/Chat Assistant
  app.post('/api/chat', async (req, res) => {
    const body = req.body ?? {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const language = normalizeLanguage(body.language);
    const deepThinking = Boolean(body.deepThinking);
    const userState = typeof body.state === 'string' ? body.state.slice(0, 60) : undefined;
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

    if (!message || message.length > 2000) {
      return res.status(400).json({
        error: 'Please enter or speak a question between 1 and 2000 characters.',
      });
    }

    try {
      const ai = getGeminiClient();
      const { schemes, sources } = retrieveRelevantSchemes(message, {
        state: userState,
        limit: 4,
      });
      const ragContext = buildRagContextForPrompt(schemes);

      const validHistory = (history as unknown[]).filter(
        (item: unknown): item is { role: string; content: string } =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as { content?: unknown }).content === 'string'
      );

      const conversationHistory = validHistory
        .map((item: { role: string; content: string }) => {
          const speaker = item.role === 'user' ? 'Citizen' : 'VoiceSahayak';
          return `${speaker}: ${item.content.slice(0, 600)}`;
        })
        .join('\n');

      const systemInstruction = `You are VoiceSahayak, a respectful, empathetic, voice-first Indian Government Services Assistant helping rural citizens, senior citizens, farmers, women, students, and workers access public welfare schemes and civic services.

LANGUAGE REQUIREMENT:
Respond entirely in ${ALLOWED_LANGUAGES[language]}. Keep sentences clear, warm, spoken-friendly, and free of bureaucratic jargon so they sound natural when read aloud.

GROUNDING & ACCURACY RULES:
1. Base your guidance primarily on the VERIFIED GOVERNMENT SOURCES provided below. Cite official scheme names, realistic benefit figures, document requirements, helpline numbers, and official .gov.in/.nic.in portals.
2. If crucial personal facts are missing (such as State, Age, Land ownership, or Ration Card status), politely ask 1–2 short follow-up questions at the end to narrow eligibility.
3. Structure your answer cleanly using short paragraphs and numbered practical steps (avoid markdown tables or dense walls of text). Keep responses concise (around 150–260 words unless Deep Reasoning requires thorough multi-scheme comparison).
4. Never ask the citizen to share full Aadhaar numbers, OTPs, or bank PINs. Remind them to submit official forms only on .gov.in portals or authorized Common Service Centres (CSC).

VERIFIED GOVERNMENT SOURCES (RAG RETRIEVAL):
${ragContext}`;

      const promptContent = conversationHistory
        ? `Previous conversation:\n${conversationHistory}\n\nLatest citizen message: ${message}`
        : `Citizen message: ${message}`;

      const model = deepThinking ? 'gemini-4-carbon' : 'gemini-4-hydrogen';

      const response = await ai.models.generateContent({
        model,
        contents: promptContent,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          },
        },
      });

      const answer = response.text?.trim();
      if (!answer) {
        return res.status(502).json({
          error: 'No response text was returned by the AI model. Please ask again.',
        });
      }

      return res.json({
        answer,
        modelUsed: model,
        usedThinkingMode: deepThinking,
        sources,
        suggestedSchemeIds: schemes.map((s) => s.id),
      });
    } catch (error) {
      return handleGeminiError(error, res, deepThinking);
    }
  });

  // 2. Deep Personalized Eligibility Analysis
  app.post('/api/eligibility-analysis', async (req, res) => {
    const body = req.body ?? {};
    const profile = body.profile as CitizenProfile | undefined;
    const matchedSummary =
      typeof body.matchedSummary === 'string' ? body.matchedSummary.slice(0, 4000) : '';
    const language = normalizeLanguage(body.language);
    const deepThinking = Boolean(body.deepThinking);

    if (!profile || typeof profile.state !== 'string' || typeof profile.age !== 'number') {
      return res.status(400).json({ error: 'Valid citizen profile is required.' });
    }

    try {
      const ai = getGeminiClient();
      const model = deepThinking ? 'gemini-4-carbon' : 'gemini-4-hydrogen';

      const safeIncome = Number.isFinite(Number(profile.annualIncomeInr))
        ? Number(profile.annualIncomeInr)
        : 0;
      const safeCategory = String(profile.socialCategory || 'general').toUpperCase();

      const prompt = `Analyze this Indian citizen's welfare profile and provide a clear, spoken-friendly priority roadmap in ${ALLOWED_LANGUAGES[language]}:

Citizen Profile:
- State: ${profile.state}
- Age: ${profile.age} | Gender: ${profile.gender || 'other'}
- Residence: ${profile.residence || 'rural'} | Occupation: ${profile.occupation || 'farmer'}
- Approximate Annual Household Income: ₹${safeIncome.toLocaleString('en-IN')}
- Category: ${safeCategory}
- BPL/Ration Card: ${profile.hasRationOrBplCard ? 'Yes' : 'No'}
- Agricultural Landholder: ${profile.ownsAgriculturalLand ? 'Yes' : 'No'}
- Girl Child under 10: ${profile.hasGirlChildUnder10 ? 'Yes' : 'No'}

Deterministic Scheme Rule Check Results:
${matchedSummary}

Explain:
1. Top 3 highest-impact schemes they should apply for first and whether these schemes can be combined safely.
2. Any subtle document or Aadhaar-NPCI DBT seeding bottlenecks to fix before visiting a CSC or portal.
3. One clear action they can take today.`;

      const response = await callWithTransientRetry(() =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction:
              'You are VoiceSahayak’s Senior Welfare Advisor. Provide practical, accurate, respectful civic advice tailored to Indian central and state welfare rules. Keep output crisp, well-structured, and easy to read aloud.',
            thinkingConfig: {
              thinkingLevel: deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
            },
          },
        })
      );

      return res.json({
        analysis: response.text?.trim() || '',
        modelUsed: model,
        usedThinkingMode: deepThinking,
      });
    } catch (error) {
      return handleGeminiError(error, res, deepThinking);
    }
  });

  // 3. Structured Complaint / Grievance Draft Generator
  app.post('/api/complaint-draft', async (req, res) => {
    const body = req.body ?? {};
    const spokenIssue =
      typeof body.spokenIssue === 'string' ? body.spokenIssue.trim() : '';
    const citizenName =
      typeof body.citizenName === 'string' && body.citizenName.trim()
        ? body.citizenName.trim().slice(0, 120)
        : 'Applicant Citizen';
    const stateDistrict =
      typeof body.stateDistrict === 'string' && body.stateDistrict.trim()
        ? body.stateDistrict.trim().slice(0, 160)
        : 'India';
    const language = normalizeLanguage(body.language);
    const deepThinking = Boolean(body.deepThinking);

    if (!spokenIssue || spokenIssue.length < 10 || spokenIssue.length > 2500) {
      return res.status(400).json({
        error: 'Please describe your issue in at least 10 characters (up to 2500).',
      });
    }

    const recommendedPortal = recommendGrievancePortal(spokenIssue);

    try {
      const ai = getGeminiClient();
      const model = deepThinking ? 'gemini-4-carbon' : 'gemini-4-hydrogen';

      const response = await ai.models.generateContent({
        model,
        contents: `Convert this citizen's spoken/written problem into a formal Indian government grievance draft.

Citizen Name: ${citizenName}
Location (State / District / Village): ${stateDistrict}
Citizen Statement: "${spokenIssue}"
Recommended Official Portal: ${recommendedPortal.name} (${recommendedPortal.url}, Helpline: ${recommendedPortal.helpline})
Citizen Preferred Language for Summary: ${ALLOWED_LANGUAGES[language]}

Write:
- formalSubject: Concise official grievance subject line in English suitable for Indian government portals.
- department: Exact likely Central Ministry or State Department name.
- category: Short grievance category label (e.g., "DBT Payment Delay", "Public Distribution System", "Civic Water Supply").
- formalLetter: Polite, factual, formal grievance text in English ready to paste into ${recommendedPortal.name} (include placeholder brackets like [Registration/Card Number] where helpful without inventing fake IDs).
- regionalSummary: Warm 2–3 sentence explanation in ${ALLOWED_LANGUAGES[language]} confirming what the formal complaint requests and what the citizen should do next.
- requiredAttachments: 3–4 practical proof documents to attach.`,
        config: {
          systemInstruction:
            'You are VoiceSahayak’s Civic Grievance Drafting Specialist. Transform plain spoken complaints into respectful, clear, actionable formal petitions for official Indian portals like CPGRAMS, PM-KISAN Helpdesk, NFSA 1967, NCH 1915, and State Jan Sunwai.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              formalSubject: { type: Type.STRING },
              department: { type: Type.STRING },
              category: { type: Type.STRING },
              formalLetter: { type: Type.STRING },
              regionalSummary: { type: Type.STRING },
              requiredAttachments: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'formalSubject',
              'department',
              'category',
              'formalLetter',
              'regionalSummary',
              'requiredAttachments',
            ],
          },
          thinkingConfig: {
            thinkingLevel: deepThinking ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          },
        },
      });

      const rawJson = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      const parsed = JSON.parse(rawJson);

      return res.json({
        ...parsed,
        recommendedPortalName: recommendedPortal.name,
        recommendedPortalUrl: recommendedPortal.url,
        helpline: recommendedPortal.helpline,
        submissionSteps: recommendedPortal.submissionSteps,
        modelUsed: model,
        usedThinkingMode: deepThinking,
      });
    } catch (error) {
      return handleGeminiError(error, res, deepThinking);
    }
  });

  // 4. Multilingual Text-to-Speech via gemini-3.8-flash-lite-tts (WAV output)
  app.post('/api/tts', async (req, res) => {
    const body = req.body ?? {};
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    const language = normalizeLanguage(body.language);
    const spokenLanguageName =
      typeof body.spokenLanguageName === 'string' && body.spokenLanguageName.trim()
        ? body.spokenLanguageName.trim().slice(0, 64)
        : ALLOWED_LANGUAGES[language];

    if (!rawText) {
      return res.status(400).json({ error: 'Text is required for speech generation.' });
    }

    // Keep TTS payload concise and speech-friendly
    const cleanedText = rawText
      .replace(/[*_`#>-]/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 1400);

    try {
      const ai = getGeminiClient();
      const response = await callWithTransientRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanedText,
                  speechMetadata: {
                    style: `Warm, respectful, calm Indian public-service counselor reading clearly in ${spokenLanguageName} at an easy-to-follow pace`,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        })
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return res.status(502).json({
          error: 'Speech synthesis did not return audio data.',
        });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (error) {
      return handleGeminiError(error, res, false);
    }
  });

  // 5. Multilingual Speech-to-Text via gemini-3.5-transcribe (with v1beta & multimodal fallback)
  app.post('/api/transcribe', async (req, res) => {
    const body = req.body ?? {};
    const audioBase64 =
      typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeTypeRaw =
      typeof body.mimeType === 'string'
        ? body.mimeType.split(';')[0].trim().toLowerCase()
        : 'audio/webm';
    const language = normalizeLanguage(body.language);

    if (!audioBase64 || audioBase64.length > 8_000_000) {
      return res.status(400).json({ error: 'Valid audio recording is required.' });
    }

    if (!ALLOWED_AUDIO_MIMES.has(mimeTypeRaw)) {
      return res.status(400).json({ error: 'Unsupported audio format.' });
    }

    const audioContents = {
      parts: [
        {
          inlineData: {
            mimeType: mimeTypeRaw,
            data: audioBase64,
          },
        },
        {
          text: `Transcribe this spoken Indian citizen query accurately in ${ALLOWED_LANGUAGES[language]}. Output only the transcribed text with no extra commentary. If no speech is audible, return an empty string.`,
        },
      ],
    };

    try {
      const ai = getGeminiClient('v1beta');
      let response;
      let modelUsed = 'gemini-3.5-transcribe';

      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: audioContents,
        });
      } catch (primaryErr) {
        const errObj = primaryErr as { status?: number; statusCode?: number; message?: string };
        const status = errObj?.status || errObj?.statusCode;
        const msg = String(errObj?.message || '').toLowerCase();
        if (status === 404 || msg.includes('not_found') || msg.includes('not found')) {
          modelUsed = 'gemini-4-hydrogen';
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: audioContents,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } else {
          throw primaryErr;
        }
      }

      return res.json({
        transcript: response.text?.trim() || '',
        modelUsed,
      });
    } catch (error) {
      return handleGeminiError(error, res, false);
    }
  });

  // 6. Wispr Flow — Any-Language Voice Dictation, Auto-Cleanup & Instant Scheme Checker
  app.post('/api/wispr-flow', async (req, res) => {
    const body = req.body ?? {};
    const audioBase64 =
      typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeTypeRaw =
      typeof body.mimeType === 'string'
        ? body.mimeType.split(';')[0].trim().toLowerCase()
        : 'audio/webm';
    const textInput =
      typeof body.text === 'string' ? body.text.trim().slice(0, 1500) : '';
    const userState =
      typeof body.state === 'string' ? body.state.trim().slice(0, 64) : undefined;

    if (!audioBase64 && !textInput) {
      return res.status(400).json({
        error: 'Please speak into the microphone or enter a question in any language.',
      });
    }

    if (audioBase64) {
      if (audioBase64.length > 8_000_000) {
        return res.status(400).json({ error: 'Audio clip is too large. Please keep recordings under 60 seconds.' });
      }
      if (!ALLOWED_AUDIO_MIMES.has(mimeTypeRaw)) {
        return res.status(400).json({ error: 'Unsupported audio format.' });
      }
    }

    try {
      const ai = getGeminiClient('v1beta');
      let rawTranscript = textInput;
      let transcribeModel = 'gemini-4-hydrogen';
      let wisprDetectedLanguage: string | undefined;

      // Step 1: Any-language Speech-to-Text when audio is supplied
      // Uses Wispr Flow REST API directly when WISPRFLOW_API_KEY is configured in Settings > Secrets,
      // and falls back seamlessly to Gemini 3.5 Transcribe when no Wispr Flow key is set.
      if (audioBase64) {
        const wisprConfig = getWisprFlowConfig();

        if (wisprConfig && mimeTypeRaw === 'audio/wav') {
          const wfResp = await fetch(wisprConfig.apiUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${wisprConfig.apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              audio: audioBase64,
              context: {
                app: { name: 'VoiceSahayak', type: 'other' },
                dictionary_context: [
                  'PM-KISAN',
                  'Ayushman Bharat',
                  'PM-JAY',
                  'PMFBY',
                  'PM Awas',
                  'Ujjwala',
                  'MGNREGA',
                  'CPGRAMS',
                  'Rythu Bharosa',
                  'Ladki Bahin',
                  'SVANidhi',
                  'Sukanya Samriddhi',
                  'e-KYC',
                  'Aadhaar',
                  'DBT',
                  'CSC',
                ],
              },
            }),
            signal: AbortSignal.timeout(25000),
          });

          if (wfResp.status === 401 || wfResp.status === 403) {
            return res.status(403).json({
              error:
                'Your Wispr Flow API key (WISPRFLOW_API_KEY) was rejected. Please verify the key in Settings > Secrets.',
              code: 'WISPRFLOW_API_KEY_INVALID',
            });
          }

          if (wfResp.ok) {
            const wfData = (await wfResp.json()) as {
              text?: string;
              detected_language?: string;
            };
            rawTranscript = (wfData.text || '').trim();
            wisprDetectedLanguage = wfData.detected_language?.trim() || undefined;
            transcribeModel = 'wispr-flow-api';
          } else {
            const errTxt = await wfResp.text().catch(() => '');
            console.error('[WisprFlow API Error]', wfResp.status, errTxt.slice(0, 240));
            return res.status(502).json({
              error:
                'Wispr Flow API returned an error while transcribing your audio. Please try again.',
              code: 'WISPRFLOW_UPSTREAM_ERROR',
            });
          }
        } else {
          const audioContents = {
            parts: [
              {
                inlineData: {
                  mimeType: mimeTypeRaw,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe the spoken audio accurately in the exact language or dialect spoken (supports any Indian language such as Hindi, Telugu, Tamil, Kannada, Malayalam, Gujarati, Punjabi, Bengali, Marathi, Odia, Urdu, Bhojpuri, Assamese, mixed Hinglish, or any international language). Preserve the native script if spoken in a regional language. Output only the spoken words. If silent, output an empty string.',
              },
            ],
          };

          try {
            transcribeModel = 'gemini-3.5-transcribe';
            const trResp = await callWithTransientRetry(() =>
              ai.models.generateContent({
                model: 'gemini-3.5-transcribe',
                contents: audioContents,
              })
            );
            rawTranscript = trResp.text?.trim() || '';
          } catch (primaryErr) {
            const errObj = primaryErr as { status?: number; statusCode?: number; message?: string };
            const status = errObj?.status || errObj?.statusCode;
            const msg = String(errObj?.message || '').toLowerCase();
            if (status === 404 || msg.includes('not_found') || msg.includes('not found')) {
              transcribeModel = 'gemini-4-hydrogen';
              const fallbackResp = await callWithTransientRetry(() =>
                ai.models.generateContent({
                  model: 'gemini-4-hydrogen',
                  contents: audioContents,
                  config: {
                    thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  },
                })
              );
              rawTranscript = fallbackResp.text?.trim() || '';
            } else {
              throw primaryErr;
            }
          }
        }

        if (!rawTranscript) {
          return res.status(422).json({
            error: 'No speech was detected in your recording. Please try speaking closer to the microphone.',
          });
        }
      }

      // Step 2: Wispr Flow polish + Auto Language Detection + English Search Intent for RAG
      const polishResp = await callWithTransientRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze this citizen's raw spoken/typed input (which may be in ANY language, dialect, or code-mixed Indian language):
"${rawTranscript}"
${wisprDetectedLanguage ? `Wispr Flow detected ISO language hint: ${wisprDetectedLanguage}\n` : ''}Citizen's current state setting (if not overridden by their query): ${userState || 'India'}

Return JSON with:
- detectedLanguageName: Human-readable language name with native script if applicable (e.g., "Kannada (ಕನ್ನಡ)", "Gujarati (ગુજરાતી)", "Hindi (हिन्दी)", "Punjabi (ਪੰਜਾਬੀ)", "Telugu (తెలుగు)", "English").
- detectedLanguageCode: 2-letter ISO-639-1 language code (e.g., "kn", "gu", "hi", "pa", "te", "ta", "ml", "bn", "mr", "en").
- cleanedText: Wispr Flow-style clean, fluent dictation in the SAME language the user spoke—remove filler words ("um", "uh", hesitations, accidental repetitions) and fix punctuation while keeping their exact meaning.
- englishSearchIntent: A concise keyword-rich English search query describing the citizen's need, occupation, state, age, or welfare category (e.g., "small farmer crop insurance and pm kisan income support in karnataka") to match Indian government schemes.
- detectedState: Indian state name if explicitly mentioned in the utterance, otherwise empty string.`,
          config: {
            systemInstruction:
              'You are Wispr Flow for VoiceSahayak. Clean spoken dictation naturally in any language without translating the cleanedText, detect the spoken language accurately, and extract an English welfare search intent for scheme retrieval.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                detectedLanguageName: { type: Type.STRING },
                detectedLanguageCode: { type: Type.STRING },
                cleanedText: { type: Type.STRING },
                englishSearchIntent: { type: Type.STRING },
                detectedState: { type: Type.STRING },
              },
              required: [
                'detectedLanguageName',
                'detectedLanguageCode',
                'cleanedText',
                'englishSearchIntent',
                'detectedState',
              ],
            },
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const polishJsonRaw = (polishResp.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '');
      const polish = JSON.parse(polishJsonRaw) as {
        detectedLanguageName?: string;
        detectedLanguageCode?: string;
        cleanedText?: string;
        englishSearchIntent?: string;
        detectedState?: string;
      };

      const detectedLanguageName = polish.detectedLanguageName?.trim() || 'English';
      const detectedLanguageCode = polish.detectedLanguageCode?.trim().toLowerCase() || 'en';
      const cleanedText = polish.cleanedText?.trim() || rawTranscript;
      const englishSearchIntent = polish.englishSearchIntent?.trim() || cleanedText;
      const effectiveState = polish.detectedState?.trim() || userState;

      // Step 3: Retrieve verified government schemes via RAG using English search intent + cleaned text
      const { schemes } = retrieveRelevantSchemes(
        `${englishSearchIntent} ${cleanedText}`,
        { state: effectiveState, limit: 3 }
      );
      const ragContext = buildRagContextForPrompt(schemes);

      // Step 4: Generate concise spoken-friendly scheme check guidance in the EXACT detected language
      const guidanceResp = await callWithTransientRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Citizen's cleaned query (${detectedLanguageName}): "${cleanedText}"
English intent: "${englishSearchIntent}"

VERIFIED GOVERNMENT SCHEMES FOUND:
${ragContext}

Write a warm, clear, concise 3 to 5 sentence response strictly in ${detectedLanguageName} (the exact language the citizen spoke):
1. Name the top 1-3 matching schemes and their exact benefit amount.
2. Mention key eligibility check and 1 immediate practical step (official portal or nearest CSC).
Keep it natural for reading aloud, with no markdown tables or raw URLs.`,
          config: {
            systemInstruction: `You are VoiceSahayak Wispr Flow Assistant. Always respond fluently in ${detectedLanguageName} using only the verified scheme details provided.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      return res.json({
        rawTranscript,
        cleanedText,
        detectedLanguageName,
        detectedLanguageCode,
        englishSearchIntent,
        spokenGuidance: guidanceResp.text?.trim() || '',
        matchedSchemes: schemes.map((s) => ({
          id: s.id,
          name: s.name,
          shortName: s.shortName,
          ministry: s.ministry,
          benefitHeadline: s.benefitHeadline,
          officialPortalName: s.officialPortalName,
          officialPortalUrl: s.officialPortalUrl,
          helpline: s.helpline,
          eligibilitySummary: s.eligibilitySummary,
        })),
        modelUsed: audioBase64
          ? `${transcribeModel} + gemini-4-hydrogen`
          : 'gemini-4-hydrogen',
      });
    } catch (error) {
      return handleGeminiError(error, res, false);
    }
  });

  // Frontend Vite Dev Middleware or Static Production Build
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VoiceSahayak server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VoiceSahayak server:', err);
  process.exit(1);
});
