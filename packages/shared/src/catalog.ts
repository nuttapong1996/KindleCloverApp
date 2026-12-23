export class CatalogError extends Error {
  readonly status: 400 | 404 | 409;
  readonly fields?: Record<string, string>;

  constructor(status: 400 | 404 | 409, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = "CatalogError";
    this.status = status;
    this.fields = fields;
  }
}

export type CatalogResource = {
  list(): Promise<unknown>;
  create(input: unknown): Promise<unknown>;
  update(id: string, input: unknown): Promise<unknown>;
};

type Authorization = {
  getUser: () => Promise<{ id: string } | null>;
  origin: () => string;
};

const headers = { "Cache-Control": "private, no-store" };
const json = (value: unknown, status = 200) => Response.json(value, { status, headers });

type RequestContext = { userId: string; input: unknown };

async function authenticatedRequest(request: Request, authorization: Authorization, operation: (context: RequestContext) => Promise<Response>) {
  try {
    const user = await authorization.getUser();
    if (!user?.id) return json({ error: "กรุณาเข้าสู่ระบบ" }, 401);
    let input: unknown;
    if (request.method !== "GET") {
      if (request.headers.get("origin") !== authorization.origin()) return json({ error: "คำขอไม่ถูกต้อง" }, 403);
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return json({ error: "รูปแบบข้อมูลไม่ถูกต้อง" }, 415);
      }
      try { input = await request.json(); } catch { return json({ error: "ข้อมูล JSON ไม่ถูกต้อง" }, 400); }
    }
    return await operation({ userId: user.id, input });
  } catch (error) {
    if (error instanceof CatalogError) return json({ error: error.message, fields: error.fields }, error.status);
    console.error("Business request failed:", error instanceof Error ? error.name : "Unknown error");
    return json({ error: "ไม่สามารถดำเนินการได้ กรุณาลองใหม่" }, 500);
  }
}

export function authenticatedJson(request: Request, authorization: Authorization, operation: (context: RequestContext) => Promise<unknown>, status = 200) {
  return authenticatedRequest(request, authorization, async context => json(await operation(context), status));
}

export function authenticatedResponse(request: Request, authorization: Authorization, operation: (context: RequestContext) => Promise<Response>) {
  return authenticatedRequest(request, authorization, operation);
}

export function catalogHandlers(dependencies: Authorization & { resource: () => CatalogResource }) {
  return {
    GET: (request: Request) => authenticatedJson(request, dependencies, () => dependencies.resource().list()),
    POST: (request: Request) => authenticatedJson(request, dependencies, ({ input }) => dependencies.resource().create(input), 201),
    PUT: (request: Request, context: { params: Promise<{ id: string }> }) => authenticatedJson(request, dependencies, async ({ input }) => dependencies.resource().update((await context.params).id, input)),
  };
}
