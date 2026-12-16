export class BodyTooLarge extends Error {}
export async function readBoundedBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new BodyTooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.byteLength > limit - size) {
        await reader.cancel();
        throw new BodyTooLarge();
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return bytes.subarray(0, size);
}

export async function readMembershipJson(request: Request): Promise<unknown> {
  const bytes = await readBoundedBody(request, 4096);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
