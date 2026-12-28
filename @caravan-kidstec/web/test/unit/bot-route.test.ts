import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { createHmac } from "node:crypto"

const replyMessage = mock(async (_payload: unknown) => ({}))
mock.module("@/app/lib/line", () => ({ client: { replyMessage } }))
const { POST } = await import("@/app/api/bot/route")

const originalSecret = process.env.CHANNEL_SECRET
const secret = "synthetic-webhook-test-secret"

function signed(body: string, key = secret): Request {
  return new Request("http://localhost/api/bot", {
    method: "POST",
    headers: {
      "x-line-signature": createHmac("sha256", key)
        .update(body)
        .digest("base64"),
    },
    body,
  })
}

beforeEach(() => {
  process.env.CHANNEL_SECRET = secret
  replyMessage.mockClear()
})
afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.CHANNEL_SECRET
  } else {
    process.env.CHANNEL_SECRET = originalSecret
  }
})

describe("LINE webhook", () => {
  test("rejects an unconfigured signing secret", async () => {
    delete process.env.CHANNEL_SECRET
    const res = await POST(signed('{"events":[]}', ""))
    expect(res.status).toBe(503)
    expect(replyMessage).not.toHaveBeenCalled()
  })

  test("rejects missing or malformed signatures", async () => {
    for (const signature of [null, "bad"]) {
      const headers = new Headers()
      if (signature !== null) {
        headers.set("x-line-signature", signature)
      }
      const response = await POST(
        new Request("http://localhost/api/bot", {
          method: "POST",
          headers,
          body: '{"events":[]}',
        }),
      )
      expect(response.status).toBe(400)
      expect(replyMessage).not.toHaveBeenCalled()
    }
  })

  test("rejects invalid signatures", async () => {
    const res = await POST(signed('{"events":[]}', "wrong"))
    expect(res.status).toBe(400)
    expect(replyMessage).not.toHaveBeenCalled()
  })

  test("rejects signed malformed JSON and invalid envelopes", async () => {
    for (const body of ["{", "null", "{}", '{"events":null}']) {
      const res = await POST(signed(body))
      expect(res.status).toBe(400)
      expect(replyMessage).not.toHaveBeenCalled()
    }
  })

  test("returns structured results for replies and ignored events", async () => {
    const response = await POST(
      signed(
        JSON.stringify({
          events: [
            {
              type: "message",
              message: { type: "text", text: "参加申込" },
              replyToken: "fake-reply-token",
            },
            { type: "follow" },
          ],
        }),
      ),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: "success",
      results: [{ status: "success" }, { status: "ignored" }],
    })
    expect(replyMessage).toHaveBeenCalledTimes(1)
  })

  test("reports a failed reply without serializing a Response object", async () => {
    replyMessage.mockRejectedValueOnce(new Error("fake upstream failure"))
    const response = await POST(
      signed(
        JSON.stringify({
          events: [
            {
              type: "message",
              message: { type: "text", text: "参加申込" },
              replyToken: "fake-reply-token",
            },
          ],
        }),
      ),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      status: "success",
      results: [{ status: "error", statusCode: 500 }],
    })
  })
})
