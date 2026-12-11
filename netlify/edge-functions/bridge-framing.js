// SPDX-License-Identifier: Apache-2.0
// Netlify keeps headers from /* on a more specific path. The bridge is the
// only page another agent site may frame, so this drops X-Frame-Options there.

export default async (_request, context) => {
  const response = await context.next();
  const headers = new Headers(response.headers);
  headers.delete("x-frame-options");
  headers.set(
    "content-security-policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; frame-ancestors *",
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

export const config = { path: "/agentic/bridge/*" };
