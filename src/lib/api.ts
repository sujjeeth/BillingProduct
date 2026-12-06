import type { QueryClient } from "@tanstack/react-query";
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  decode: (input: unknown) => T,
): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) throw new ApiError(0, "Backend connection is not configured.");
  let response: Response;
  try {
    response = await fetch(
      base.replace(/\/$/, "") + "/" + path.replace(/^\//, ""),
      {
        ...init,
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json", ...init.headers },
      },
    );
  } catch {
    throw new ApiError(0, "Network request failed. Please retry.");
  }
  if (!response.ok)
    throw new ApiError(
      response.status,
      response.status === 401
        ? "Sign in to continue."
        : response.status === 403
          ? "Access to this school is restricted."
          : "The request could not be completed.",
    );
  return decode(await response.json());
}
export async function clearSchoolSession(client: QueryClient) {
  await client.cancelQueries();
  client.clear();
}
