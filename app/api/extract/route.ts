import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateMenuJson, type ExtractFormat } from "../menuSchema";

const API_KEY = process.env.OPENROUTER_API_KEY;
const MODEL_ID = process.env.OPENROUTER_MODEL_ID || "anthropic/claude-haiku-4-5";
const SKILL_PROMPT_RELATIVE_PATH = "app/skill/skill.md";
const SKILL_PROMPT_PATH = join(process.cwd(), "app", "skill", "skill.md");
const MAX_REPAIR_ATTEMPTS = 1;

const VALID_FORMATS = new Set(["v1", "v2"]);

type ExtractRequestBody = {
  base64Image?: unknown;
  mimeType?: unknown;
  format?: unknown;
};

type OpenRouterResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

type ChatMessage = {
  role: "system" | "user";
  content:
    | string
    | Array<
        | { type: "image_url"; image_url: { url: string } }
        | { type: "text"; text: string }
      >;
};

let skillPromptCache: Record<"v1" | "v2", string> | null = null;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function extractSkillPrompt(content: string, format: "v1" | "v2"): string {
  const sectionMatch = content.match(
    new RegExp(`(?:^|\\r?\\n)##\\s+${format}\\s*\\r?\\n([\\s\\S]*?)(?=\\r?\\n##\\s+|$)`)
  );
  const section = sectionMatch?.[1]?.trim();
  if (!section) {
    throw new Error(`Missing ${format} prompt section in ${SKILL_PROMPT_RELATIVE_PATH}.`);
  }

  const fencedPrompt = section.match(/^```(?:text)?\s*([\s\S]*?)\s*```$/i);
  return (fencedPrompt?.[1] ?? section).trim();
}

async function loadSkillPrompts(): Promise<Record<"v1" | "v2", string>> {
  if (skillPromptCache) return skillPromptCache;

  const content = await readFile(SKILL_PROMPT_PATH, "utf8");
  skillPromptCache = {
    v1: extractSkillPrompt(content, "v1"),
    v2: extractSkillPrompt(content, "v2"),
  };

  return skillPromptCache;
}

function safeUpstreamError(status: number): string {
  if (status === 401) return "Authentication failed. Check your API key configuration.";
  if (status === 403) return "Access denied by the AI service.";
  if (status === 429) return "Rate limit reached. Please wait a moment and try again.";
  if (status === 413) return "Image is too large for the AI model to process.";
  if (status >= 500 && status <= 599) {
    return "The AI service is temporarily unavailable. Please try again.";
  }
  return "An unexpected error occurred while contacting the AI service.";
}

async function callOpenRouter(req: NextRequest, messages: ChatMessage[]): Promise<Response> {
  return fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": req.headers.get("origin") ?? "https://menu-extractor.vercel.app",
      "X-Title": "Schemafy",
    },
    body: JSON.stringify({
      model: MODEL_ID,
      messages,
      temperature: 0.1,
      max_tokens: 30720,
    }),
  });
}

async function readOpenRouterContent(upstream: Response): Promise<string | NextResponse> {
  if (!upstream.ok) {
    const rawBody = await upstream.text().catch(() => "(unreadable)");
    console.error(`[extract] Upstream error ${upstream.status}:`, rawBody);
    return jsonError(safeUpstreamError(upstream.status), upstream.status);
  }

  const data = (await upstream.json()) as OpenRouterResponse;

  if (data.error) {
    console.error("[extract] Model error:", data.error.message);
    return jsonError("The AI model returned an error. Please try again.", 502);
  }

  const rawContent = data.choices?.[0]?.message?.content;
  if (!rawContent) {
    return jsonError("Empty response from AI model.", 502);
  }

  return rawContent;
}

function buildExtractionMessages(
  systemPrompt: string,
  base64Image: string,
  mimeType: string
): ChatMessage[] {
  return [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        {
          type: "image_url",
          image_url: { url: `data:${mimeType};base64,${base64Image}` },
        },
        {
          type: "text",
          text: "Extract all menu items from this image and return the structured JSON.",
        },
      ],
    },
  ];
}

function buildRepairMessages(
  systemPrompt: string,
  format: ExtractFormat,
  invalidJson: string,
  validationError: string
): ChatMessage[] {
  return [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `The previous ${format.toUpperCase()} menu extraction did not match the required schema.

Validation error:
${validationError}

Repair the response below. Return ONLY one valid JSON array matching the required ${format.toUpperCase()} schema. Do not add markdown or explanation.

Invalid response:
${invalidJson}`,
    },
  ];
}

export async function POST(req: NextRequest) {
  if (!API_KEY) {
    return jsonError("Server misconfiguration: API key is not set.", 500);
  }

  let body: ExtractRequestBody;
  try {
    body = (await req.json()) as ExtractRequestBody;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const { base64Image, mimeType, format } = body;

  if (!base64Image || typeof base64Image !== "string") {
    return jsonError("Missing or invalid field: base64Image", 400);
  }
  if (!mimeType || typeof mimeType !== "string") {
    return jsonError("Missing or invalid field: mimeType", 400);
  }
  if (!format || typeof format !== "string" || !VALID_FORMATS.has(format)) {
    return jsonError('Invalid field: format must be "v1" or "v2"', 400);
  }

  if (base64Image.length > 28 * 1024 * 1024) {
    return jsonError("Image too large. Maximum source size is 20 MB.", 413);
  }

  const requestedFormat = format as ExtractFormat;
  let systemPrompt: string;
  try {
    const skillPrompts = await loadSkillPrompts();
    systemPrompt = skillPrompts[requestedFormat];
  } catch (err) {
    console.error("[extract] Failed to load skill prompt:", err);
    return jsonError("Server misconfiguration: extraction skill prompt is not available.", 500);
  }

  try {
    const upstream = await callOpenRouter(
      req,
      buildExtractionMessages(systemPrompt, base64Image, mimeType)
    );
    const rawContent = await readOpenRouterContent(upstream);
    if (rawContent instanceof NextResponse) return rawContent;

    let validation = validateMenuJson(rawContent, requestedFormat);
    let lastContent = rawContent;

    for (let attempt = 0; !validation.ok && attempt < MAX_REPAIR_ATTEMPTS; attempt++) {
      console.warn(`[extract] Schema validation failed; attempting repair: ${validation.error}`);
      const repairUpstream = await callOpenRouter(
        req,
        buildRepairMessages(systemPrompt, requestedFormat, lastContent, validation.error)
      );
      const repairedContent = await readOpenRouterContent(repairUpstream);
      if (repairedContent instanceof NextResponse) return repairedContent;
      lastContent = repairedContent;
      validation = validateMenuJson(repairedContent, requestedFormat);
    }

    if (!validation.ok) {
      console.error("[extract] Schema validation failed after repair:", validation.error);
      return jsonError("The AI response could not be repaired into valid menu JSON.", 502);
    }

    return NextResponse.json({ result: validation.jsonText });
  } catch (err) {
    console.error("[extract] Unexpected error:", err);
    return jsonError("An unexpected server error occurred. Please try again.", 500);
  }
}
