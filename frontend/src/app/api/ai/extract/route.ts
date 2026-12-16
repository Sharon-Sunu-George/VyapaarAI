import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

interface InventoryContextItem {
  id: number;
  sku: string;
  canonical_name: string;
  unit: string;
  unit_price: number;
}

interface AliasContextItem {
  raw_alias: string;
  inventory_item_id: number;
  canonical_name: string;
}

interface ParsedItemOutput {
  rawText: string;
  matchedSkuId: number | null;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
  confidence: "high" | "medium" | "low";
  matchSource: "memory" | "inventory" | "unmatched";
}

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg",
  kilo: "kg",
  kgs: "kg",
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  l: "L",
  ltr: "L",
  litre: "L",
  liter: "L",
  ml: "ml",
  pcs: "pcs",
  pc: "pcs",
  piece: "pcs",
  pieces: "pcs",
  pkt: "pkt",
  pkts: "pkt",
  packet: "pkt",
  packets: "pkt",
  pack: "pkt",
  box: "box",
  dozen: "dozen",
  dz: "dozen",
};

function defensiveJsonParse(raw: string): unknown {
  let cleaned = raw.trim();
  // Strip markdown code fences if present
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  // Remove trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, "$1");
  return JSON.parse(cleaned);
}

function deterministicFallbackParse(
  rawText: string,
  inventory: InventoryContextItem[],
  aliases: AliasContextItem[]
): { extractedText: string; items: ParsedItemOutput[] } {
  const segments = rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedItemOutput[] = [];

  for (const seg of segments) {
    let qty = 1;
    let unit = "pcs";
    let rawName = seg;

    const leadMatch = seg.match(
      /^\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz)?\b\s*(?:of\s+)?(.+)$/i
    );
    if (leadMatch) {
      qty = parseFloat(leadMatch[1]) || 1;
      unit = UNIT_ALIASES[(leadMatch[2] || "").toLowerCase()] || "pcs";
      rawName = leadMatch[3].trim();
    } else {
      const trailMatch = seg.match(
        /^(.+?)\s*(?:x|\*)?\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz)?\s*$/i
      );
      if (trailMatch) {
        rawName = trailMatch[1].trim();
        qty = parseFloat(trailMatch[2]) || 1;
        unit = UNIT_ALIASES[(trailMatch[3] || "").toLowerCase()] || "pcs";
      }
    }

    const qLower = rawName.toLowerCase();
    const aliasMatch = aliases.find(
      (a) =>
        a.raw_alias.toLowerCase() === qLower ||
        seg.toLowerCase().includes(a.raw_alias.toLowerCase())
    );
    const invFromAlias = aliasMatch
      ? inventory.find((i) => i.id === aliasMatch.inventory_item_id)
      : undefined;

    const invMatch =
      invFromAlias ||
      inventory.find((i) => i.canonical_name.toLowerCase().includes(qLower)) ||
      inventory.find((i) =>
        qLower
          .split(/\s+/)
          .some((w) => w.length > 2 && i.canonical_name.toLowerCase().includes(w))
      );

    if (invMatch) {
      items.push({
        rawText: seg,
        matchedSkuId: invMatch.id,
        itemName: invMatch.canonical_name,
        quantity: qty,
        unit: invMatch.unit || unit,
        unitPrice: invMatch.unit_price,
        lineTotal: Math.round(invMatch.unit_price * qty * 100) / 100,
        confidence: invFromAlias ? "high" : "medium",
        matchSource: invFromAlias ? "memory" : "inventory",
      });
    } else {
      items.push({
        rawText: seg,
        matchedSkuId: null,
        itemName: rawName || seg,
        quantity: qty,
        unit,
        unitPrice: 0,
        lineTotal: 0,
        confidence: "low",
        matchSource: "unmatched",
      });
    }
  }

  return { extractedText: rawText, items };
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let rawText = "";
    let imageBase64: string | undefined;
    let imageMimeType = "image/jpeg";
    let inventory: InventoryContextItem[] = [];
    let aliases: AliasContextItem[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawText = String(formData.get("raw_text") || formData.get("rawText") || "").trim();
      const file = formData.get("file");
      if (file instanceof File && file.size > 0) {
        const buf = Buffer.from(await file.arrayBuffer());
        imageBase64 = buf.toString("base64");
        imageMimeType = file.type || "image/jpeg";
      }
    } else {
      const body = await req.json();
      rawText = String(body.rawText || body.raw_text || "").trim();
      imageBase64 = body.imageBase64;
      imageMimeType = body.imageMimeType || "image/jpeg";
      inventory = Array.isArray(body.inventory) ? body.inventory : [];
      aliases = Array.isArray(body.aliases) ? body.aliases : [];
    }

    const ALLOWED_IMAGE_MIMES = new Set([
      "image/jpeg",
      "image/png",
      "image/webp",
    ]);

    if (imageBase64 && !ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
      return NextResponse.json(
        {
          error: `Unsupported image format (${imageMimeType}). Please upload a JPEG, PNG, or WebP image.`,
        },
        { status: 415 }
      );
    }

    if (!rawText && !imageBase64) {
      return NextResponse.json(
        { error: "Provide either rawText or an image." },
        { status: 422 }
      );
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ||
      process.env.gemini_api_key ||
      ""
    ).trim();
    if (!apiKey) {
      if (rawText) {
        const fallback = deterministicFallbackParse(rawText, inventory, aliases);
        return NextResponse.json({
          ...fallback,
          fallbackUsed: true,
          fallbackReason: "GEMINI_API_KEY not configured; used offline Hinglish parser.",
        });
      }
      return NextResponse.json(
        {
          error:
            "GEMINI_API_KEY is not configured on the server for image OCR.",
        },
        { status: 503 }
      );
    }

    const systemPrompt = `You are VyapaarAI, an expert Indian kirana store order parser.
Parse the customer's Hinglish/English WhatsApp message or handwritten parchi image into structured line items.
Ground your matches ONLY in the provided Inventory SKUs and Learned Aliases:
Inventory: ${JSON.stringify(inventory.slice(0, 80))}
Learned Aliases: ${JSON.stringify(aliases.slice(0, 80))}

Rules:
1. Understand Hinglish quantities & slang (e.g., "adha kilo" = 0.5 kg, "ek packet" = 1 pkt, "chini" = sugar, "doodh" = milk).
2. For handwritten parchi images, carefully read product names, quantities, and units. If handwriting, quantity, or item name is unclear or ambiguous, set confidence="low" and NEVER silently guess unreadable quantities.
3. If an item matches a Learned Alias, set matchSource="memory" and confidence="high".
4. If an item matches an Inventory SKU, set matchSource="inventory" and use its exact id, canonical_name, unit, and unit_price.
5. Never hallucinate prices or fake SKU IDs. If no match exists, set matchedSkuId=null, unitPrice=0, lineTotal=0, confidence="low", matchSource="unmatched".`;

    const parts: Array<Record<string, unknown>> = [{ text: systemPrompt }];
    if (rawText) {
      parts.push({ text: `Customer Order Text:\n${rawText}` });
    }
    if (imageBase64) {
      const cleanBase64 = imageBase64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ""
      );
      parts.push({
        inlineData: {
          mimeType: imageMimeType,
          data: cleanBase64,
        },
      });
    }

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                extractedText: { type: "STRING" },
                items: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      rawText: { type: "STRING" },
                      matchedSkuId: { type: "INTEGER", nullable: true },
                      itemName: { type: "STRING" },
                      quantity: { type: "NUMBER" },
                      unit: { type: "STRING" },
                      unitPrice: { type: "NUMBER" },
                      lineTotal: { type: "NUMBER" },
                      confidence: {
                        type: "STRING",
                        enum: ["high", "medium", "low"],
                      },
                      matchSource: {
                        type: "STRING",
                        enum: ["memory", "inventory", "unmatched"],
                      },
                    },
                    required: [
                      "rawText",
                      "itemName",
                      "quantity",
                      "unit",
                      "unitPrice",
                      "lineTotal",
                      "confidence",
                      "matchSource",
                    ],
                  },
                },
              },
              required: ["extractedText", "items"],
            },
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error("Gemini API error:", geminiRes.status, errText);
      if (rawText) {
        const fallback = deterministicFallbackParse(rawText, inventory, aliases);
        return NextResponse.json({
          ...fallback,
          fallbackUsed: true,
          fallbackReason: `Gemini API returned ${geminiRes.status}; used fallback parser.`,
        });
      }
      return NextResponse.json(
        { error: `AI provider error (${geminiRes.status}). Please try again.` },
        { status: 502 }
      );
    }

    const geminiJson = await geminiRes.json();
    const textOutput =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    const parsed = defensiveJsonParse(textOutput) as {
      extractedText?: string;
      items?: ParsedItemOutput[];
    };

    return NextResponse.json({
      extractedText: parsed.extractedText || rawText || "Image Parchi",
      items: Array.isArray(parsed.items) ? parsed.items : [],
      fallbackUsed: false,
    });
  } catch (err) {
    console.error("AI extract route error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error during AI extraction.",
      },
      { status: 500 }
    );
  }
}
