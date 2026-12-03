import type { NextRequest } from "next/server";

function unavailable(request: NextRequest) {
  if (
    request.method === "GET" &&
    request.nextUrl.pathname === "/api/v1/site-status"
  ) {
    return Response.json({
      accountsEnabled: false,
      judgeEnabled: false,
      arenaAiEnabled: false,
    });
  }

  return Response.json(
    {
      detail:
        "The CodeArena backend is offline. You can still browse problems and try the demo.",
    },
    { status: 503 },
  );
}

export {
  unavailable as GET,
  unavailable as POST,
  unavailable as PUT,
  unavailable as PATCH,
  unavailable as DELETE,
};
