import { HTTPFetchError, validateSignature, type webhook } from "@line/bot-sdk"
import { client } from "@/app/lib/line"

export function GET(): Response {
  return Response.json({
    status: "success",
    message: "Connected successfully!",
  })
}

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get("x-line-signature")
  const secret = process.env.CHANNEL_SECRET
  if (!secret) {
    return Response.json(
      { status: "error", message: "Webhook unavailable" },
      { status: 503 },
    )
  }
  if (!signature) {
    return Response.json(
      { status: "error", message: "No signature" },
      { status: 400 },
    )
  }
  const buffer = Buffer.from(await request.arrayBuffer())
  if (!validateSignature(buffer, secret, signature)) {
    return Response.json(
      { status: "error", message: "signature validation failed" },
      { status: 400 },
    )
  }

  let payload: unknown
  try {
    payload = JSON.parse(buffer.toString())
  } catch {
    return Response.json(
      { status: "error", message: "Invalid JSON" },
      { status: 400 },
    )
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("events" in payload) ||
    !Array.isArray(payload.events)
  ) {
    return Response.json(
      { status: "error", message: "Invalid events" },
      { status: 400 },
    )
  }
  const events: webhook.Event[] = payload.events

  const results = await Promise.all(
    events.map(async (event: webhook.Event) => {
      try {
        const replied = await textEventHandler(event)
        return { status: replied ? "success" : "ignored" }
      } catch (error: unknown) {
        if (error instanceof HTTPFetchError) {
          return {
            status: "error",
            statusCode: error.status,
            xLineRequestId: error.headers.get("x-line-request-id"),
          }
        }
        return { status: "error", statusCode: 500 }
      }
    }),
  )

  return Response.json({
    status: "success",
    results,
  })
}

async function textEventHandler(event: webhook.Event): Promise<boolean> {
  if (event.type !== "message" || event.message.type !== "text") {
    return false
  }

  if (!event.replyToken) {
    return false
  }

  if (event.message.text.includes("参加申込")) {
    await client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: "text",
          text: "定員に達したため、\n申込受付を終了しました。\n次回募集をお待ち下さい。",
        },
      ],
    })
    return true
  }
  return false
}
