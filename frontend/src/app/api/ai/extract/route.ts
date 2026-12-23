import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

function readBackendEnvKey(keyName: string): string {
  try {
    const envPath = path.resolve(process.cwd(), "..", "backend", ".env");
    if (!fs.existsSync(envPath)) return "";
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const k = trimmed.slice(0, eqIdx).trim();
      if (k.toLowerCase() === keyName.toLowerCase()) {
        return trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    // ignore fs errors
  }
  return "";
}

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
  bori: "bori",
  peti: "peti",
  tin: "tin",
  bottle: "bottle",
  btl: "bottle",
  jar: "jar",
  can: "can",
  bag: "bag",
  pouch: "pouch",
  pouches: "pouch",
  bundle: "bundle",
  dabba: "dabba",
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
      /^\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz|bori|peti|tin|bottle|btl|jar|can|bag|pouches|pouch|bundle|dabba)?\b\s*(?:of\s+)?(.+)$/i
    );
    if (leadMatch) {
      qty = parseFloat(leadMatch[1]) || 1;
      unit = UNIT_ALIASES[(leadMatch[2] || "").toLowerCase()] || "pcs";
      rawName = leadMatch[3].trim();
    } else {
      const trailMatch = seg.match(
        /^(.+?)\s*(?:x|\*)?\s*(\d+(?:\.\d+)?)\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|piece|pieces|pkt|pkts|packet|packets|pack|box|dozen|dz|bori|peti|tin|bottle|btl|jar|can|bag|pouches|pouch|bundle|dabba)?\s*$/i
      );
      if (trailMatch) {
        rawName = trailMatch[1].trim();
        qty = parseFloat(trailMatch[2]) || 1;
        unit = UNIT_ALIASES[(trailMatch[3] || "").toLowerCase()] || "pcs";
      }
    }

    // Strip trailing pack-size tokens (e.g. "aashirvaad aata 10kg" -> "aashirvaad aata") for fuzzy lookup
    const cleanName = rawName
      .replace(/\s+\d+(?:\.\d+)?\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|pkt|pkts|pack)\b/gi, "")
      .trim();
    const qLower = (cleanName || rawName).toLowerCase();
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

function reconcileItemsWithLedger(
  rawItems: ParsedItemOutput[],
  inventory: InventoryContextItem[],
  aliases: AliasContextItem[]
): ParsedItemOutput[] {
  const invById = new Map(inventory.map((i) => [i.id, i]));
  return rawItems.map((it) => {
    const qty = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
    let inv =
      it.matchedSkuId != null ? invById.get(it.matchedSkuId) : undefined;
    let matchSource: ParsedItemOutput["matchSource"] = it.matchSource || "unmatched";
    let confidence: ParsedItemOutput["confidence"] = it.confidence || "medium";

    if (!inv) {
      const qRaw = (it.rawText || "").toLowerCase().trim();
      const qName = (it.itemName || "").toLowerCase().trim();
      const cleaned = qName
        .replace(
          /\s+\d+(?:\.\d+)?\s*(kg|kilo|kgs|g|gm|gms|gram|grams|l|ltr|litre|liter|ml|pcs|pc|pkt|pkts|pack)\b/gi,
          ""
        )
        .trim();

      const aliasHit = aliases.find((a) => {
        const al = a.raw_alias.toLowerCase();
        return al === cleaned || al === qName || (al.length >= 3 && (qRaw.includes(al) || qName.includes(al)));
      });
      if (aliasHit) {
        inv = invById.get(aliasHit.inventory_item_id);
        if (inv) {
          matchSource = "memory";
          confidence = "high";
        }
      }

      if (!inv && cleaned) {
        inv =
          inventory.find((i) => i.canonical_name.toLowerCase() === cleaned) ||
          inventory.find((i) => i.canonical_name.toLowerCase().includes(cleaned)) ||
          inventory.find((i) =>
            cleaned
              .split(/\s+/)
              .filter((w) => w.length >= 3)
              .some((w) => i.canonical_name.toLowerCase().includes(w))
          );
        if (inv) {
          matchSource = "inventory";
          confidence = "medium";
        }
      }
    }

    if (inv) {
      const unitPrice = inv.unit_price;
      let adjustedQty = qty;
      const reqUnit = (it.unit || "").toLowerCase();
      const invUnit = (inv.unit || "").toLowerCase();
      const isPackSku = ["pkt", "packet", "pack", "bag", "bori", "box", "bottle", "pouch", "jar", "tin", "can"].includes(invUnit);
      const isBulkReq = ["kg", "g", "l", "ml"].includes(reqUnit);

      if (isPackSku && isBulkReq) {
        const packMatch = inv.canonical_name.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|l|ltr|litre|ml)\b/i);
        if (packMatch) {
          const packVal = parseFloat(packMatch[1]);
          const rawPackUnit = packMatch[2].toLowerCase();
          const normPackUnit =
            rawPackUnit === "gm" ? "g" : rawPackUnit.startsWith("l") ? "l" : rawPackUnit;
          if (normPackUnit === reqUnit && packVal > 0) {
            if (Math.abs(qty - packVal) < 0.001) {
              adjustedQty = 1;
            } else {
              // Requested bulk weight does not match pack weight (e.g. 2kg vs 5kg pkt).
              // Default to 1 pack and flag for merchant review instead of multiplying.
              adjustedQty = 1;
              confidence = "medium";
            }
          }
        }
      }

      return {
        ...it,
        matchedSkuId: inv.id,
        itemName: inv.canonical_name,
        quantity: adjustedQty,
        unit: inv.unit || it.unit || "pcs",
        unitPrice,
        lineTotal: Math.round(unitPrice * adjustedQty * 100) / 100,
        confidence,
        matchSource: matchSource === "unmatched" ? "inventory" : matchSource,
      };
    }

    return {
      ...it,
      matchedSkuId: null,
      quantity: qty,
      unitPrice: 0,
      lineTotal: 0,
      confidence: "low",
      matchSource: "unmatched",
    };
  });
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
      readBackendEnvKey("GEMINI_API_KEY") ||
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

    const GEMINI_MODELS = [
      process.env.GEMINI_MODEL,
      "gemini-3-flash-preview",
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-flash-latest",
      "gemini-2.5-flash",
    ].filter((m): m is string => Boolean(m && m.trim()));

    const requestBody = JSON.stringify({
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
    });

    const perModelTimeoutMs = imageBase64 ? 25000 : 15000;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const deadline = Date.now() + 52000;

    let geminiRes: Response | null = null;
    let lastFetchErr: unknown = null;
    for (const model of GEMINI_MODELS) {
      if (Date.now() > deadline) break;
      const maxAttempts = 2;
      let done = false;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (Date.now() > deadline) break;
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: requestBody,
              signal: AbortSignal.timeout(perModelTimeoutMs),
            }
          );
          geminiRes = res;
          if (res.ok) {
            done = true;
            break;
          }
          if (res.status === 503 || res.status === 429) {
            if (attempt === 0 && Date.now() + 1500 < deadline) {
              await sleep(1000);
              continue;
            }
            break; // try next model
          }
          if (res.status !== 404) {
            done = true; // non-retryable client/server error
          }
          break;
        } catch (fetchErr) {
          lastFetchErr = fetchErr;
          if (attempt === 0 && Date.now() + 1500 < deadline) {
            await sleep(800);
            continue;
          }
        }
      }
      if (done) break;
    }

    if (!geminiRes && lastFetchErr) {
      const msg =
        lastFetchErr instanceof Error
          ? lastFetchErr.message
          : "Network fetch failed";
      if (rawText) {
        const fallback = deterministicFallbackParse(rawText, inventory, aliases);
        return NextResponse.json({
          ...fallback,
          fallbackUsed: true,
          fallbackReason: `Could not reach Gemini API (${msg}); used offline Hinglish parser.`,
        });
      }
      return NextResponse.json(
        {
          error: `Could not reach Gemini API from this machine (${msg}). Check your internet/VPN/proxy, or run the local FastAPI backend for offline OCR.`,
        },
        { status: 503 }
      );
    }

    if (!geminiRes || !geminiRes.ok) {
      const status = geminiRes ? geminiRes.status : 500;
      const errText = geminiRes ? await geminiRes.text() : "No response";
      console.error("Gemini API error:", status, errText);
      if (rawText) {
        const fallback = deterministicFallbackParse(rawText, inventory, aliases);
        return NextResponse.json({
          ...fallback,
          fallbackUsed: true,
          fallbackReason: `Gemini API returned ${status}; used fallback parser.`,
        });
      }
      return NextResponse.json(
        { error: `AI provider error (${status}). Please try again.` },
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

    const reconciled = reconcileItemsWithLedger(
      Array.isArray(parsed.items) ? parsed.items : [],
      inventory,
      aliases
    );

    return NextResponse.json({
      extractedText: parsed.extractedText || rawText || "Image Parchi",
      items: reconciled,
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
